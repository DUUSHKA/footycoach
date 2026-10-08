import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uploadToGemini } from "@/lib/engine/files";
import { POST } from "@/app/api/upload/route";

const noSleep = () => Promise.resolve();
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const stream = () => new Response("abc").body as ReadableStream<Uint8Array>;
const meta = { bytes: 3, mimeType: "video/mp4" };

function fakeFetch(states: string[]) {
  let polls = 0;
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/upload/v1beta/files")) {
      return new Response("{}", { status: 200, headers: { "X-Goog-Upload-URL": "https://up.example/session" } });
    }
    if (u === "https://up.example/session") {
      expect(init?.method).toBe("PUT");
      expect((init as { duplex?: string }).duplex).toBe("half");
      return json({ file: { name: "files/abc", uri: "https://g/files/abc", mimeType: "video/mp4", expirationTime: "2026-10-10T00:00:00Z" } });
    }
    const state = states[Math.min(polls++, states.length - 1)];
    return json({ name: "files/abc", state });
  });
  return fn;
}

beforeEach(() => vi.stubEnv("GEMINI_API_KEY", "test-key"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("uploadToGemini", () => {
  it("returns the file uri once ACTIVE", async () => {
    const f = fakeFetch(["PROCESSING", "ACTIVE"]);
    const r = await uploadToGemini(stream(), meta, f as unknown as typeof fetch, noSleep);
    expect(r).toEqual({ ok: true, fileUri: "https://g/files/abc", mimeType: "video/mp4", expiresAt: "2026-10-10T00:00:00Z" });
    const start = f.mock.calls[0];
    expect((start[1]!.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
  });

  it("reports a FAILED file", async () => {
    const r = await uploadToGemini(stream(), meta, fakeFetch(["FAILED"]) as unknown as typeof fetch, noSleep);
    expect(r).toEqual({ ok: false, message: "Google couldn't process this clip. Try a shorter clip or a different format." });
  });

  it("gives up after 45 polls", async () => {
    const f = fakeFetch(["PROCESSING"]);
    const sleep = vi.fn(noSleep);
    const r = await uploadToGemini(stream(), meta, f as unknown as typeof fetch, sleep);
    expect(r).toEqual({ ok: false, message: "Processing took too long. Try again." });
    expect(f.mock.calls.filter((c) => String(c[0]).includes("/v1beta/files/abc"))).toHaveLength(45);
  });

  it("puts a timeout signal on the start, upload and every poll request", async () => {
    const f = fakeFetch(["PROCESSING", "ACTIVE"]);
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await uploadToGemini(stream(), meta, f as unknown as typeof fetch, noSleep);
    expect(f).toHaveBeenCalledTimes(4);
    for (const c of f.mock.calls) expect(c[1]?.signal).toBeInstanceOf(AbortSignal);
    expect(timeout.mock.calls.map((c) => c[0])).toEqual([30_000, 180_000, 15_000, 15_000]);
  });

  it("maps a start or upload timeout to an upload failure", async () => {
    const timedOut = () => Promise.reject(new DOMException("t", "TimeoutError"));
    const start = vi.fn(timedOut);
    expect(await uploadToGemini(stream(), meta, start as unknown as typeof fetch, noSleep)).toEqual({
      ok: false,
      message: "The upload failed. Try again.",
    });
    const base = fakeFetch(["ACTIVE"]);
    const put = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
      String(url) === "https://up.example/session" ? timedOut() : base(url, init),
    );
    expect(await uploadToGemini(stream(), meta, put as unknown as typeof fetch, noSleep)).toEqual({
      ok: false,
      message: "The upload failed. Try again.",
    });
  });

  it("maps a poll timeout to processing took too long", async () => {
    const base = fakeFetch(["ACTIVE"]);
    const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
      String(url).includes("/v1beta/files/abc") ? Promise.reject(new DOMException("t", "TimeoutError")) : base(url, init),
    );
    expect(await uploadToGemini(stream(), meta, f as unknown as typeof fetch, noSleep)).toEqual({
      ok: false,
      message: "Processing took too long. Try again.",
    });
  });

  it("waits 2 s between polls by default", async () => {
    vi.useFakeTimers();
    try {
      const p = uploadToGemini(stream(), meta, fakeFetch(["PROCESSING", "ACTIVE"]) as unknown as typeof fetch);
      await vi.advanceTimersByTimeAsync(2000);
      expect((await p).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

function req(headers: Record<string, string>) {
  return new Request("http://localhost/api/upload", { method: "POST", headers, body: "abc" });
}

describe("POST /api/upload", () => {
  it("rejects over 200 MB with 413 and never calls Google", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    const res = await POST(req({ "content-type": "video/mp4", "content-length": "201000000" }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ message: "That clip is too large. Use a shorter or lower-quality clip." });
    expect(f).not.toHaveBeenCalled();
  });

  it("returns 502 with a readable message when Google refuses the upload start", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("nope", { status: 500 }));
    const res = await POST(req({ "content-type": "video/mp4", "content-length": "3" }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ message: "The upload failed. Try again." });
  });

  it("handles fetch throwing (network down) with a readable 502", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    const res = await POST(req({ "content-type": "video/mp4", "content-length": "3" }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ message: "The upload failed. Try again." });
  });

  it("rejects a missing content length", async () => {
    const res = await POST(new Request("http://localhost/api/upload", { method: "POST", headers: { "content-type": "video/mp4" } }));
    expect(res.status).toBe(400);
  });

  it("rejects non-video types with 415", async () => {
    const res = await POST(req({ "content-type": "image/png", "content-length": "3" }));
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ message: "That file isn't a video." });
  });
});
