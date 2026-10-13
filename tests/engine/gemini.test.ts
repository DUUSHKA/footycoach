import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { generateJson } from "@/lib/engine/gemini";
import { AGENTIC_VIDEO_PART } from "@/lib/engine/config/models";

const schema = z.object({ a: z.number() });
const base = {
  model: "gemini-test",
  fileUri: "files/abc",
  mimeType: "video/mp4",
  prompt: "SECRET PROMPT TEXT",
  fps: 6 as number | null,
  videoProcessing: "fixedFps" as const,
  schema,
};

function reply(text: string | null, extra: Record<string, unknown> = {}, finishReason?: string) {
  const body = {
    candidates: text === null ? [] : [{ content: { parts: [{ text }] }, ...(finishReason ? { finishReason } : {}) }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10, thoughtsTokenCount: 5 },
    ...extra,
  };
  return new Response(JSON.stringify(body), { status: 200 });
}

describe("generateJson", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
  });
  afterEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  it("sends key in header, not URL, and fps in videoMetadata", async () => {
    const f = vi.fn().mockResolvedValue(reply('{"a":1}'));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, value: { a: 1 }, usage: { inputTokens: 100, outputTokens: 15 } });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent");
    expect(String(url)).not.toContain("key=");
    expect(init.headers["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(init.body);
    expect(body.contents[0].role).toBe("user");
    expect(body.contents[0].parts[0]).toEqual({
      fileData: { fileUri: "files/abc", mimeType: "video/mp4" },
      videoMetadata: { fps: 6 },
    });
    expect(body.contents[0].parts[1]).toEqual({ text: "SECRET PROMPT TEXT" });
    expect(body.generationConfig.maxOutputTokens).toBe(8192);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema).toBeTruthy();
  });

  it("counts agentic tool-use prompt tokens as input", async () => {
    const usageMetadata = { promptTokenCount: 162, candidatesTokenCount: 116, thoughtsTokenCount: 185, toolUsePromptTokenCount: 1726 };
    const f = vi.fn().mockResolvedValue(reply('{"a":1}', { usageMetadata }));
    const r = await generateJson({ ...base, videoProcessing: "agentic" }, f as unknown as typeof fetch);
    expect(r.ok && r.usage).toEqual({ inputTokens: 162 + 1726, outputTokens: 116 + 185 });
  });

  it("agentic: no fps, agentic field present", async () => {
    const f = vi.fn().mockResolvedValue(reply('{"a":1}'));
    await generateJson({ ...base, videoProcessing: "agentic" }, f as unknown as typeof fetch);
    const part = JSON.parse(f.mock.calls[0][1].body).contents[0].parts[0];
    expect(part.videoMetadata).toBeUndefined();
    expect(part).toMatchObject(AGENTIC_VIDEO_PART);
  });

  it("skips thought parts", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: '{"a":' }, { text: "2}" }] } }],
        }),
        { status: 200 },
      ),
    );
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: true, value: { a: 2 } });
  });

  it("retries once on invalid JSON and sums usage", async () => {
    const f = vi.fn().mockResolvedValueOnce(reply("not json")).mockResolvedValueOnce(reply('{"a":3}'));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(2);
    expect(r).toEqual({ ok: true, value: { a: 3 }, usage: { inputTokens: 200, outputTokens: 30 } });
  });

  it("two invalid responses -> schema failure", async () => {
    const f = vi.fn().mockResolvedValueOnce(reply('{"a":"x"}')).mockResolvedValueOnce(reply("nope"));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ ok: false, kind: "schema" });
  });

  it("HTTP 429 -> http, no retry, no prompt in message", async () => {
    const f = vi.fn().mockResolvedValue(new Response("rate limited", { status: 429 }));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, kind: "http" });
    if (!r.ok) {
      expect(r.message).toContain("429");
      expect(r.message).not.toContain("SECRET PROMPT TEXT");
      expect(r.message).not.toContain("test-key");
    }
  });

  it("agentic 400 mentions agentic may be unsupported", async () => {
    const f = vi.fn().mockResolvedValue(new Response("Unknown name mediaProcessing " + "x".repeat(500), { status: 400 }));
    const r = await generateJson({ ...base, videoProcessing: "agentic" }, f as unknown as typeof fetch);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).toMatch(/agentic/i);
      expect(r.message).toContain("generateContent");
      expect(r.message).toContain("Unknown name mediaProcessing");
      expect(r.message.length).toBeLessThan(600);
    }
  });

  it("non-agentic 400 has no agentic hint", async () => {
    const f = vi.fn().mockResolvedValue(new Response("bad", { status: 400 }));
    const r = await generateJson(base, f as unknown as typeof fetch);
    if (!r.ok) expect(r.message).not.toMatch(/agentic/i);
  });

  it("empty candidates -> empty, no retry", async () => {
    const f = vi.fn().mockResolvedValue(reply(null));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, kind: "empty" });
  });

  it("timeout -> timeout kind", async () => {
    const f = vi.fn().mockRejectedValue(new DOMException("t", "TimeoutError"));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, kind: "timeout" });
  });

  it("encodes the model id in the URL", async () => {
    const f = vi.fn().mockResolvedValue(reply('{"a":1}'));
    await generateJson({ ...base, model: "odd/model?x" }, f as unknown as typeof fetch);
    expect(f.mock.calls[0][0]).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/odd%2Fmodel%3Fx:generateContent",
    );
  });

  it("MAX_TOKENS: retries once with maxOutputTokens doubled", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(reply('{"a":', {}, "MAX_TOKENS"))
      .mockResolvedValueOnce(reply('{"a":4}', {}, "STOP"));
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: true, value: { a: 4 } });
    const tokens = f.mock.calls.map((c) => JSON.parse(c[1].body).generationConfig.maxOutputTokens);
    expect(tokens).toEqual([8192, 16384]);
  });

  it("MAX_TOKENS with no text also retries with more tokens, capped at 16384", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(reply("", {}, "MAX_TOKENS"))
      .mockResolvedValueOnce(reply('{"a":5}'));
    const r = await generateJson({ ...base, maxOutputTokens: 12000 }, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: true, value: { a: 5 } });
    expect(JSON.parse(f.mock.calls[1][1].body).generationConfig.maxOutputTokens).toBe(16384);
  });

  it("MAX_TOKENS at the cap: no retry with the same body, finishReason in the message", async () => {
    const f = vi.fn().mockResolvedValue(reply('{"a":', {}, "MAX_TOKENS"));
    const r = await generateJson({ ...base, maxOutputTokens: 16384 }, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, kind: "schema" });
    if (!r.ok) expect(r.message).toContain("MAX_TOKENS");
  });

  it("surfaces finishReason on empty and schema failures", async () => {
    const empty = vi.fn().mockResolvedValue(reply("", {}, "SAFETY"));
    const e = await generateJson(base, empty as unknown as typeof fetch);
    expect(e).toMatchObject({ ok: false, kind: "empty" });
    if (!e.ok) expect(e.message).toContain("SAFETY");
    const bad = vi.fn().mockImplementation(async () => reply('{"a":"x"}', {}, "STOP"));
    const b = await generateJson(base, bad as unknown as typeof fetch);
    expect(bad).toHaveBeenCalledTimes(2);
    if (!b.ok) expect(b.message).toContain("STOP");
  });

  it("missing key -> http without fetch", async () => {
    delete process.env.GEMINI_API_KEY;
    const f = vi.fn();
    const r = await generateJson(base, f as unknown as typeof fetch);
    expect(f).not.toHaveBeenCalled();
    expect(r).toEqual({ ok: false, kind: "http", message: "GEMINI_API_KEY is not set." });
  });
});
