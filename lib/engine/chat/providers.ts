import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { CHAT_CONFIG, resolveProvider, type ChatProvider } from "@/lib/engine/config/chat";
import { toResponseJsonSchema } from "@/lib/engine/result";

export type { ChatProvider };

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ImageInput {
  mediaType: "image/jpeg";
  base64: string;
}

export type ChatEffort = "low" | "medium" | "high";

export type ProviderResult<T> =
  | { ok: true; value: T; stopReason?: string }
  | { ok: false; kind: "unavailable" | "refusal" | "bad_output" | "error"; detail: string };

export type AnthropicLike = Pick<Anthropic, "beta">;

export interface ChatDeps {
  env?: NodeJS.ProcessEnv;
  anthropic?: AnthropicLike;
  fetch?: typeof fetch;
}

export interface ChatTextArgs {
  system: string;
  turns: ChatTurn[];
  maxTokens: number;
  effort?: ChatEffort;
}

export interface ChatJsonArgs<T> {
  system: string;
  text: string;
  image?: ImageInput;
  schema: z.ZodType<T>;
  maxTokens: number;
  effort?: ChatEffort;
}

type Fail = Extract<ProviderResult<never>, { ok: false }>;
type BetaParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type BetaContent = Anthropic.Beta.Messages.BetaContentBlockParam;

const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const GEMINI_TIMEOUT_MS = 60_000;
const DETAIL_MAX = 300;

function fail(kind: Fail["kind"], detail: string, secret: string): Fail {
  const clean = secret ? detail.split(secret).join("[key]") : detail;
  return { ok: false, kind, detail: clean.slice(0, DETAIL_MAX) };
}

function noKey(): Fail {
  return { ok: false, kind: "unavailable", detail: "No chat API key is set." };
}

function parseJson<T>(text: string, schema: z.ZodType<T>, secret: string): ProviderResult<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail("bad_output", "Response was not valid JSON.", secret);
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return { ok: true, value: parsed.data };
  const issues = parsed.error.issues
    .slice(0, 3)
    .map((i) => `${i.path.join(".")}: ${i.message}`)
    .join("; ");
  return fail("bad_output", `Response failed validation: ${issues}`, secret);
}

function withStop<T>(r: ProviderResult<T>, stopReason: string | undefined): ProviderResult<T> {
  return r.ok && stopReason ? { ...r, stopReason } : r;
}

// ---------- Anthropic ----------

async function anthropicCall(
  params: Omit<BetaParams, "model" | "betas" | "fallbacks">,
  deps: ChatDeps,
  env: NodeJS.ProcessEnv,
): Promise<ProviderResult<string>> {
  const key = env.ANTHROPIC_API_KEY ?? "";
  const client = deps.anthropic ?? new Anthropic({ apiKey: key });
  try {
    const res = await client.beta.messages.create({
      ...params,
      model: CHAT_CONFIG.anthropic.model,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
    });
    // Check the stop reason before reading content: a refusal may carry partial text.
    if (res.stop_reason === "refusal") return fail("refusal", "Claude declined the request.", key);
    const text = res.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    if (!text.trim()) return fail("bad_output", `Claude returned no text (stop_reason ${res.stop_reason}).`, key);
    return { ok: true, value: text, stopReason: res.stop_reason ?? undefined };
  } catch (e) {
    return anthropicError(e, key);
  }
}

function anthropicError(e: unknown, key: string): Fail {
  if (
    e instanceof Anthropic.AuthenticationError ||
    e instanceof Anthropic.PermissionDeniedError ||
    e instanceof Anthropic.RateLimitError ||
    e instanceof Anthropic.InternalServerError ||
    e instanceof Anthropic.APIConnectionError
  ) {
    return fail("unavailable", `Anthropic ${e.status ?? "connection"}: ${e.message}`, key);
  }
  if (e instanceof Anthropic.APIError) return fail("error", `Anthropic ${e.status}: ${e.message}`, key);
  return fail("error", `Anthropic call failed: ${e instanceof Error ? e.message : "unknown error"}`, key);
}

// ---------- Gemini ----------

interface GeminiResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
}

const GEMINI_BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);

async function geminiCall(body: object, deps: ChatDeps, env: NodeJS.ProcessEnv): Promise<ProviderResult<string>> {
  const key = env.GEMINI_API_KEY ?? "";
  const fetchImpl = deps.fetch ?? fetch;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(CHAT_CONFIG.gemini.model)}:generateContent`;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });
  } catch (e) {
    return fail("unavailable", `Gemini request failed: ${e instanceof Error ? e.message : "network error"}`, key);
  }
  if (!res.ok) {
    // fail() scrubs the key before truncating.
    const text = await res.text().catch(() => "");
    // 404 means a wrong model id or URL: a config bug, not an outage.
    const down = [401, 403, 429].includes(res.status) || res.status >= 500;
    return fail(down ? "unavailable" : "error", `Gemini API error ${res.status}: ${text}`, key);
  }
  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  const candidate = data.candidates?.[0];
  const blocked = data.promptFeedback?.blockReason ?? (GEMINI_BLOCKED.has(candidate?.finishReason ?? "") ? candidate?.finishReason : undefined);
  if (blocked) return fail("refusal", `Gemini blocked the request (${blocked}).`, key);
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text.trim()) return fail("bad_output", `Gemini returned no text (finishReason ${candidate?.finishReason ?? "none"}).`, key);
  return { ok: true, value: text, stopReason: candidate?.finishReason };
}

// Gemini ignores `effort`: the thinking-level field for the configured Gemini model
// isn't confirmed, so it runs at the model's default thinking.

// ---------- Public API ----------

export async function chatText(args: ChatTextArgs, deps: ChatDeps = {}): Promise<ProviderResult<string>> {
  const env = deps.env ?? process.env;
  const provider = resolveProvider(env);
  if (!provider) return noKey();
  if (args.turns.at(-1)?.role !== "user") return fail("error", "Last turn must be from the user.", "");
  if (provider === "anthropic") {
    return anthropicCall(
      {
        max_tokens: args.maxTokens,
        system: args.system,
        messages: args.turns.map((t) => ({ role: t.role, content: t.text })),
        ...(args.effort ? { output_config: { effort: args.effort } } : {}),
      },
      deps,
      env,
    );
  }
  return geminiCall(
    {
      systemInstruction: { parts: [{ text: args.system }] },
      contents: args.turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.text }] })),
      generationConfig: { maxOutputTokens: args.maxTokens },
    },
    deps,
    env,
  );
}

export async function chatJson<T>(args: ChatJsonArgs<T>, deps: ChatDeps = {}): Promise<ProviderResult<T>> {
  const env = deps.env ?? process.env;
  const provider = resolveProvider(env);
  if (!provider) return noKey();
  if (provider === "anthropic") {
    const content: BetaContent[] = [];
    if (args.image) {
      content.push({ type: "image", source: { type: "base64", media_type: args.image.mediaType, data: args.image.base64 } });
    }
    content.push({ type: "text", text: args.text });
    const r = await anthropicCall(
      {
        max_tokens: args.maxTokens,
        system: args.system,
        messages: [{ role: "user", content }],
        output_config: {
          format: betaZodOutputFormat(args.schema),
          ...(args.effort ? { effort: args.effort } : {}),
        },
      },
      deps,
      env,
    );
    return r.ok ? withStop(parseJson(r.value, args.schema, env.ANTHROPIC_API_KEY ?? ""), r.stopReason) : r;
  }
  const parts: object[] = [];
  if (args.image) parts.push({ inlineData: { mimeType: args.image.mediaType, data: args.image.base64 } });
  parts.push({ text: args.text });
  const r = await geminiCall(
    {
      systemInstruction: { parts: [{ text: args.system }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        maxOutputTokens: args.maxTokens,
        responseMimeType: "application/json",
        responseJsonSchema: toResponseJsonSchema(args.schema),
      },
    },
    deps,
    env,
  );
  return r.ok ? withStop(parseJson(r.value, args.schema, env.GEMINI_API_KEY ?? ""), r.stopReason) : r;
}
