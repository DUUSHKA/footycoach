import "server-only";
import type { z } from "zod";
import { AGENTIC_VIDEO_PART, type VideoProcessing } from "@/lib/engine/config/models";
import { toResponseJsonSchema } from "@/lib/engine/result";

export interface GenerateArgs<T> {
  model: string;
  fileUri: string;
  mimeType: string;
  prompt: string;
  fps: number | null;
  videoProcessing: VideoProcessing;
  schema: z.ZodType<T>;
  maxOutputTokens?: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export type GenerateResult<T> =
  | { ok: true; value: T; usage: Usage }
  | { ok: false; kind: "http" | "empty" | "schema" | "timeout"; message: string; usage?: Usage };

const TIMEOUT_MS = 120_000;

interface GeminiPart {
  text?: string;
  thought?: boolean;
}
interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

function buildBody<T>(a: GenerateArgs<T>) {
  const agentic = a.videoProcessing === "agentic";
  const fixedFps = a.videoProcessing === "fixedFps";
  return {
    contents: [
      {
        role: "user",
        parts: [
          {
            fileData: { fileUri: a.fileUri, mimeType: a.mimeType },
            ...(fixedFps && a.fps ? { videoMetadata: { fps: a.fps } } : {}),
            ...(agentic ? AGENTIC_VIDEO_PART : {}),
          },
          { text: a.prompt },
        ],
      },
    ],
    generationConfig: {
      maxOutputTokens: a.maxOutputTokens ?? 8192,
      responseMimeType: "application/json",
      responseJsonSchema: toResponseJsonSchema(a.schema),
    },
  };
}

function isTimeout(e: unknown): boolean {
  const name = (e as { name?: unknown } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

export async function generateJson<T>(
  args: GenerateArgs<T>,
  fetchImpl: typeof fetch = fetch,
): Promise<GenerateResult<T>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, kind: "http", message: "GEMINI_API_KEY is not set." };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${args.model}:generateContent`;
  const body = JSON.stringify(buildBody(args));
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  let lastProblem = "";

  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      if (isTimeout(e)) {
        return { ok: false, kind: "timeout", message: `Gemini request timed out after ${TIMEOUT_MS / 1000}s.`, usage };
      }
      return { ok: false, kind: "http", message: `Gemini request failed: ${e instanceof Error ? e.message : "network error"}`, usage };
    }

    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      let message = `Gemini API error ${res.status}: ${detail}`;
      if (res.status === 400 && args.videoProcessing === "agentic") {
        message = `Gemini API error 400: the agentic video option may not be supported on generateContent. API said: ${detail}`;
      }
      return { ok: false, kind: "http", message, usage };
    }

    const data = (await res.json().catch(() => ({}))) as GeminiResponse;
    usage.inputTokens += data.usageMetadata?.promptTokenCount ?? 0;
    usage.outputTokens +=
      (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0);

    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("");
    if (!text.trim()) return { ok: false, kind: "empty", message: "Gemini returned no text.", usage };

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      lastProblem = "response was not valid JSON";
      continue;
    }
    const parsed = args.schema.safeParse(json);
    if (parsed.success) return { ok: true, value: parsed.data, usage };
    lastProblem = `response failed validation: ${parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ")}`;
  }

  return { ok: false, kind: "schema", message: `Gemini ${lastProblem} (after retry).`, usage };
}
