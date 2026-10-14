import { beforeEach, describe, expect, it, vi } from "vitest";

const runAnalysis = vi.fn();
vi.mock("@/lib/engine/run", () => ({ runAnalysis: (...a: unknown[]) => runAnalysis(...a) }));
import { POST } from "@/app/api/analyze/route";

const valid = {
  mode: "single",
  techniqueId: "curl",
  fileUri: "https://generativelanguage.googleapis.com/v1beta/files/abc",
  mimeType: "video/mp4",
  durationSec: 8,
  measurements: null,
};
const post = (body: unknown) =>
  POST(new Request("http://localhost/api/analyze", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => { runAnalysis.mockReset(); });

describe("POST /api/analyze", () => {
  it("400s without a techniqueId", async () => {
    const { techniqueId: _t, ...rest } = valid;
    const res = await post(rest);
    expect(res.status).toBe(400);
    expect(runAnalysis).not.toHaveBeenCalled();
  });

  it("passes a valid body to runAnalysis and returns the outcome", async () => {
    const outcome = { status: "error", message: "Unknown technique." };
    runAnalysis.mockResolvedValue({
      outcome,
      usage: { inputTokens: 1, outputTokens: 1 },
      calls: 1,
      signals: {},
      diagnostics: ["slowMo: http RAW_DIAGNOSTIC"],
    });
    const res = await post(valid);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ outcome });
    expect(text).not.toContain("RAW_DIAGNOSTIC");
    expect(runAnalysis.mock.calls[0][0]).toMatchObject({ techniqueId: "curl" });
    expect(runAnalysis.mock.calls[0][1]).toHaveProperty("generate");
  });

  it("returns a generic 500 that leaks nothing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    runAnalysis.mockImplementation(() => {
      throw new Error("SECRET PROMPT TEXT");
    });
    const res = await post(valid);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).toBe(JSON.stringify({ message: "Something went wrong. Try again." }));
    expect(text).not.toContain("SECRET");
  });

  it("400s when the fileUri is not a Gemini file", async () => {
    for (const fileUri of ["https://evil.example/v1beta/files/abc", "http://generativelanguage.googleapis.com/x", "https://generativelanguage.googleapis.com.evil.example/x"]) {
      const res = await post({ ...valid, fileUri });
      expect(res.status).toBe(400);
    }
    expect(runAnalysis).not.toHaveBeenCalled();
  });

  it("accepts mode consistency and rejects an unknown mode", async () => {
    runAnalysis.mockResolvedValue({ outcome: { status: "error", message: "x" }, usage: {}, calls: 0, signals: {}, diagnostics: [] });
    expect((await post({ ...valid, mode: "consistency" })).status).toBe(200);
    expect(runAnalysis.mock.calls[0][0]).toMatchObject({ mode: "consistency" });
    expect((await post({ ...valid, mode: "nope" })).status).toBe(400);
    expect(runAnalysis).toHaveBeenCalledTimes(1);
  });

  describe("sequence mode", () => {
    const seq = { ...valid, mode: "sequence", techniqueId: "sequence" };
    const resolved = { outcome: { status: "error", message: "x" }, usage: {}, calls: 0, signals: {}, diagnostics: [] };

    it("accepts the sequence id with known hints and passes them on", async () => {
      runAnalysis.mockResolvedValue(resolved);
      const hints = ["inside_foot_curl", "inside_foot_curl"];
      expect((await post({ ...seq, hints })).status).toBe(200);
      expect(runAnalysis.mock.calls[0][0]).toMatchObject({ mode: "sequence", techniqueId: "sequence", hints });
      expect(runAnalysis.mock.calls[0][1].content).toHaveProperty("listTechniques");
      expect((await post(seq)).status).toBe(200);
    });

    it("400s for an unknown hint, 9 hints, or another techniqueId", async () => {
      expect((await post({ ...seq, hints: ["not_a_technique"] })).status).toBe(400);
      expect((await post({ ...seq, hints: Array(9).fill("inside_foot_curl") })).status).toBe(400);
      expect((await post({ ...seq, techniqueId: "inside_foot_curl" })).status).toBe(400);
      expect(runAnalysis).not.toHaveBeenCalled();
    });
  });

  describe("shot mode", () => {
    const shot = { ...valid, mode: "shot", techniqueId: "shot", shot: { mode: "penalty", distanceM: 11 } };
    const resolved = { outcome: { status: "error", message: "x" }, usage: {}, calls: 0, signals: {}, diagnostics: [] };

    it("accepts the shot id with a shot choice and passes it on", async () => {
      runAnalysis.mockResolvedValue(resolved);
      expect((await post(shot)).status).toBe(200);
      expect(runAnalysis.mock.calls[0][0]).toMatchObject({
        mode: "shot",
        techniqueId: "shot",
        shot: { mode: "penalty", distanceM: 11 },
      });
      for (const distanceM of [null, 2.7, 46]) {
        expect((await post({ ...shot, shot: { mode: "openplay", distanceM } })).status).toBe(200);
      }
      expect(runAnalysis).toHaveBeenCalledTimes(4);
    });

    it("400s for a missing shot, a bad shot mode, an out-of-range distance or another techniqueId", async () => {
      const { shot: _s, ...noShot } = shot;
      expect((await post(noShot)).status).toBe(400);
      expect((await post({ ...shot, shot: { mode: "corner", distanceM: 11 } })).status).toBe(400);
      expect((await post({ ...shot, shot: { mode: "penalty" } })).status).toBe(400);
      for (const distanceM of [2.6, 46.1, -5]) {
        expect((await post({ ...shot, shot: { mode: "penalty", distanceM } })).status).toBe(400);
      }
      expect((await post({ ...shot, techniqueId: "curl" })).status).toBe(400);
      expect(runAnalysis).not.toHaveBeenCalled();
    });

    it("400s for a shot choice sent with another mode, or the shot id with another mode", async () => {
      const choice = { mode: "penalty", distanceM: 11 };
      expect((await post({ ...valid, shot: choice })).status).toBe(400);
      expect((await post({ ...valid, mode: "consistency", shot: choice })).status).toBe(400);
      expect((await post({ ...valid, mode: "sequence", techniqueId: "sequence", shot: choice })).status).toBe(400);
      expect((await post({ ...valid, techniqueId: "shot" })).status).toBe(400);
      expect(runAnalysis).not.toHaveBeenCalled();
    });
  });

  it("400s on invalid JSON", async () => {
    const res = await POST(new Request("http://localhost/api/analyze", { method: "POST", body: "{" }));
    expect(res.status).toBe(400);
  });
});
