import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { CHAT_CONFIG, CHAT_EFFORT, CHAT_MAX_TOKENS, DIAGRAM_MAX_TOKENS, resolveProvider } from "@/lib/engine/config/chat";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import { chatJson, chatText, type AnthropicLike } from "@/lib/engine/chat/providers";

const ANTHROPIC_KEY = "sk-ant-secret-key";
const GEMINI_KEY = "gemini-secret-key";
const asEnv = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
const anthropicEnv = asEnv({ ANTHROPIC_API_KEY: ANTHROPIC_KEY });
const geminiEnv = asEnv({ GEMINI_API_KEY: GEMINI_KEY });

function message(content: unknown[], stop_reason = "end_turn") {
  return { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content, stop_reason };
}

function fakeClient(impl: () => Promise<unknown>) {
  const create = vi.fn<(params: unknown) => Promise<unknown>>(impl);
  return { client: { beta: { messages: { create } } } as unknown as AnthropicLike, create };
}

function geminiReply(parts: unknown[], extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ candidates: [{ content: { parts }, ...extra }] }), { status: 200 });
}

const turns = [
  { role: "user" as const, text: "How was my kick?" },
  { role: "assistant" as const, text: "Solid." },
  { role: "user" as const, text: "What next?" },
];

describe("resolveProvider", () => {
  it("defaults to auto with a reviewBy date and the configured models", () => {
    expect(CHAT_CONFIG.provider).toBe("auto");
    expect(CHAT_CONFIG.anthropic.model).toBe("claude-opus-5-5");
    expect(CHAT_CONFIG.anthropic.reviewBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(CHAT_CONFIG.gemini.model).toBe(ENGINE_CONFIG.main.id);
    expect(CHAT_MAX_TOKENS).toBe(4000);
    expect(CHAT_EFFORT).toBe("low");
    expect(DIAGRAM_MAX_TOKENS).toBe(8000);
  });

  it("picks anthropic with both keys", () => {
    expect(resolveProvider({ ...anthropicEnv, ...geminiEnv })).toBe("anthropic");
  });

  it("picks gemini with only the Gemini key", () => {
    expect(resolveProvider(geminiEnv)).toBe("gemini");
  });

  it("returns null with no keys", () => {
    expect(resolveProvider(asEnv({}))).toBeNull();
  });

  it("honours an explicit provider config", () => {
    const both = { ...anthropicEnv, ...geminiEnv };
    expect(resolveProvider(both, "gemini")).toBe("gemini");
    expect(resolveProvider(both, "anthropic")).toBe("anthropic");
    expect(resolveProvider(geminiEnv, "anthropic")).toBeNull();
    expect(resolveProvider(anthropicEnv, "gemini")).toBeNull();
  });
});

describe("chatText (anthropic)", () => {
  it("sends the model, fallbacks beta, system and turns with no prefill", async () => {
    const { client, create } = fakeClient(async () => message([{ type: "text", text: "Keep " }, { type: "text", text: "going." }]));
    const r = await chatText({ system: "SYS", turns, maxTokens: 600 }, { env: anthropicEnv, anthropic: client });
    expect(r).toEqual({ ok: true, value: "Keep going.", stopReason: "end_turn" });
    const params = create.mock.calls[0][0] as Record<string, unknown>;
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(params.fallbacks).toBe("default");
    expect(params.max_tokens).toBe(600);
    expect(params.system).toBe("SYS");
    expect(params.thinking).toBeUndefined();
    expect(params.output_config).toBeUndefined();
    const msgs = params.messages as { role: string; content: string }[];
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(msgs[2].content).toBe("What next?");
    expect(msgs.at(-1)?.role).toBe("user");
  });

  it("sends effort when set", async () => {
    const { client, create } = fakeClient(async () => message([{ type: "text", text: "Ok." }]));
    await chatText({ system: "S", turns, maxTokens: 4000, effort: "low" }, { env: anthropicEnv, anthropic: client });
    const params = create.mock.calls[0][0] as Record<string, unknown>;
    expect(params.output_config).toEqual({ effort: "low" });
  });

  it("returns the stop reason so callers can log truncation", async () => {
    const { client } = fakeClient(async () => message([{ type: "text", text: "Cut" }], "max_tokens"));
    const r = await chatText({ system: "S", turns, maxTokens: 10 }, { env: anthropicEnv, anthropic: client });
    expect(r).toEqual({ ok: true, value: "Cut", stopReason: "max_tokens" });
  });

  it("rejects turns that end with an assistant turn, no call made", async () => {
    const { client, create } = fakeClient(async () => message([{ type: "text", text: "x" }]));
    const r = await chatText({ system: "S", turns: turns.slice(0, 2), maxTokens: 10 }, { env: anthropicEnv, anthropic: client });
    expect(r).toEqual({ ok: false, kind: "error", detail: "Last turn must be from the user." });
    expect(create).not.toHaveBeenCalled();
  });

  it("refusal stop reason -> refusal, content not read", async () => {
    const { client } = fakeClient(async () => message([{ type: "text", text: "partial" }], "refusal"));
    const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: anthropicEnv, anthropic: client });
    expect(r).toMatchObject({ ok: false, kind: "refusal" });
  });

  it("401 -> unavailable, detail has no key", async () => {
    const err = new Anthropic.AuthenticationError(401, { type: "error" }, `invalid x-api-key ${ANTHROPIC_KEY}`, new Headers());
    const { client } = fakeClient(async () => {
      throw err;
    });
    const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: anthropicEnv, anthropic: client });
    expect(r).toMatchObject({ ok: false, kind: "unavailable" });
    if (!r.ok) expect(r.detail).not.toContain(ANTHROPIC_KEY);
  });

  it("rate limit and connection errors -> unavailable; bad request -> error", async () => {
    const cases: [unknown, string][] = [
      [new Anthropic.RateLimitError(429, {}, "slow down", new Headers()), "unavailable"],
      [new Anthropic.InternalServerError(529, {}, "overloaded", new Headers()), "unavailable"],
      [new Anthropic.APIConnectionError({ message: "offline" }), "unavailable"],
      [new Anthropic.BadRequestError(400, {}, "bad", new Headers()), "error"],
      [new Anthropic.NotFoundError(404, {}, "no such model", new Headers()), "error"],
    ];
    for (const [err, kind] of cases) {
      const { client } = fakeClient(async () => {
        throw err;
      });
      const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: anthropicEnv, anthropic: client });
      expect(r).toMatchObject({ ok: false, kind });
    }
  });

  it("no key for any provider -> unavailable", async () => {
    const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: asEnv({}) });
    expect(r).toMatchObject({ ok: false, kind: "unavailable" });
  });
});

describe("chatJson (anthropic)", () => {
  const schema = z.object({ title: z.string() });
  const image = { mediaType: "image/jpeg" as const, base64: "QUJD" };

  it("sends structured output format and the image, returns parsed value", async () => {
    const { client, create } = fakeClient(async () => message([{ type: "text", text: '{"title":"Curl"}' }]));
    const r = await chatJson({ system: "S", text: "Compare", image, schema, maxTokens: 2000 }, { env: anthropicEnv, anthropic: client });
    expect(r).toEqual({ ok: true, value: { title: "Curl" }, stopReason: "end_turn" });
    const params = create.mock.calls[0][0] as Record<string, unknown>;
    expect(params.fallbacks).toBe("default");
    const format = (params.output_config as { format: { type: string } }).format;
    expect(format.type).toBe("json_schema");
    expect((params.output_config as { effort?: string }).effort).toBeUndefined();
    const content = (params.messages as { content: unknown[] }[])[0].content;
    expect(content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } });
    expect(content[1]).toEqual({ type: "text", text: "Compare" });
  });

  it("merges effort with the output format", async () => {
    const { client, create } = fakeClient(async () => message([{ type: "text", text: '{"title":"Curl"}' }]));
    await chatJson({ system: "S", text: "x", schema, maxTokens: 8000, effort: "medium" }, { env: anthropicEnv, anthropic: client });
    const config = (create.mock.calls[0][0] as { output_config: { effort: string; format: { type: string } } }).output_config;
    expect(config.effort).toBe("medium");
    expect(config.format.type).toBe("json_schema");
  });

  it("invalid JSON -> bad_output", async () => {
    const { client } = fakeClient(async () => message([{ type: "text", text: "not json" }]));
    const r = await chatJson({ system: "S", text: "x", schema, maxTokens: 100 }, { env: anthropicEnv, anthropic: client });
    expect(r).toMatchObject({ ok: false, kind: "bad_output" });
  });

  it("schema mismatch -> bad_output", async () => {
    const { client } = fakeClient(async () => message([{ type: "text", text: '{"title":3}' }]));
    const r = await chatJson({ system: "S", text: "x", schema, maxTokens: 100 }, { env: anthropicEnv, anthropic: client });
    expect(r).toMatchObject({ ok: false, kind: "bad_output" });
  });
});

describe("gemini path", () => {
  it("text: key in header, system instruction, model roles, concatenated parts", async () => {
    const f = vi.fn().mockResolvedValue(
      geminiReply([{ text: "thinking", thought: true }, { text: "Plant " }, { text: "deeper." }]),
    );
    const r = await chatText({ system: "SYS", turns, maxTokens: 600 }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, value: "Plant deeper." });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${ENGINE_CONFIG.main.id}:generateContent`);
    expect(init.headers["x-goog-api-key"]).toBe(GEMINI_KEY);
    const body = JSON.parse(init.body);
    expect(body.systemInstruction).toEqual({ parts: [{ text: "SYS" }] });
    expect(body.contents.map((c: { role: string }) => c.role)).toEqual(["user", "model", "user"]);
    expect(body.contents[1].parts).toEqual([{ text: "Solid." }]);
    expect(body.generationConfig.maxOutputTokens).toBe(600);
  });

  it("json: inline JPEG part and response schema; invalid JSON -> bad_output", async () => {
    const schema = z.object({ title: z.string() });
    const f = vi.fn().mockResolvedValue(geminiReply([{ text: "{oops" }]));
    const r = await chatJson(
      { system: "S", text: "Compare", image: { mediaType: "image/jpeg", base64: "QUJD" }, schema, maxTokens: 100 },
      { env: geminiEnv, fetch: f as unknown as typeof fetch },
    );
    expect(r).toMatchObject({ ok: false, kind: "bad_output" });
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(body.contents[0].parts[0]).toEqual({ inlineData: { mimeType: "image/jpeg", data: "QUJD" } });
    expect(body.contents[0].parts[1]).toEqual({ text: "Compare" });
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema).toBeTruthy();
  });

  it("json: valid output parses", async () => {
    const schema = z.object({ title: z.string() });
    const f = vi.fn().mockResolvedValue(geminiReply([{ text: '{"title":' }, { text: '"Curl"}' }]));
    const r = await chatJson({ system: "S", text: "x", schema, maxTokens: 100 }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, value: { title: "Curl" } });
  });

  it("safety block -> refusal", async () => {
    const f = vi.fn().mockResolvedValue(geminiReply([], { finishReason: "SAFETY" }));
    const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
    expect(r).toMatchObject({ ok: false, kind: "refusal" });
  });

  it("HTTP 401/503 -> unavailable, 400 -> error, detail has no key", async () => {
    for (const [status, kind] of [[401, "unavailable"], [503, "unavailable"], [400, "error"], [404, "error"]] as const) {
      const f = vi.fn().mockResolvedValue(new Response(`bad key ${GEMINI_KEY}`, { status }));
      const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
      expect(r).toMatchObject({ ok: false, kind });
      if (!r.ok) {
        expect(r.detail).toContain(String(status));
        expect(r.detail).not.toContain(GEMINI_KEY);
      }
    }
  });

  it("scrubs the key even when it sits past the truncation point", async () => {
    const f = vi.fn().mockResolvedValue(new Response("x".repeat(280) + GEMINI_KEY, { status: 400 }));
    const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.detail).not.toContain(GEMINI_KEY.slice(0, 6));
  });

  it("returns the finish reason", async () => {
    const f = vi.fn().mockResolvedValue(geminiReply([{ text: "Cut" }], { finishReason: "MAX_TOKENS" }));
    const r = await chatText({ system: "S", turns, maxTokens: 600, effort: "low" }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, value: "Cut", stopReason: "MAX_TOKENS" });
    expect(JSON.parse(f.mock.calls[0][1].body).generationConfig.thinkingConfig).toBeUndefined();
  });

  it("network failure -> unavailable", async () => {
    const f = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const r = await chatText({ system: "S", turns, maxTokens: 600 }, { env: geminiEnv, fetch: f as unknown as typeof fetch });
    expect(r).toMatchObject({ ok: false, kind: "unavailable" });
  });
});
