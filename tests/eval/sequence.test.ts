import { describe, expect, it, vi } from "vitest";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import type { AnyOutcome } from "@/lib/engine/modes";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { evalClip, type EvalClipDeps } from "@/scripts/eval/clip";
import { renderMarkdown, type ClipRow } from "@/scripts/eval/report";
import { clipPasses } from "@/scripts/eval/score";

const base = {
  name: "seq-1",
  techniqueId: SEQUENCE_ID,
  level: "intermediate",
  mode: "sequence",
  case: "sequence",
  expected: { status: "ok", techniques: ["a", "b", "c"] },
};
const manifest = (over: Record<string, unknown> = {}): ClipManifest => ClipManifestSchema.parse({ ...base, ...over });
const messages = (input: unknown): string[] => {
  const r = ClipManifestSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

const seq = (ids: string[], overallScore = 70): AnyOutcome =>
  ({ status: "ok", result: { overallScore, skills: ids.map((techniqueId) => ({ techniqueId })) } }) as unknown as AnyOutcome;
const single = (overallScore: number): AnyOutcome =>
  ({ status: "ok", result: { overallScore, contactAt: "0:01", improvements: [] } }) as unknown as AnyOutcome;
const refilm = { status: "refilm", reason: "dark", filmingTips: [] } as unknown as AnyOutcome;

describe("sequence manifest", () => {
  it("accepts a sequence manifest with optional hints", () => {
    expect(ClipManifestSchema.safeParse(base).success).toBe(true);
    expect(ClipManifestSchema.safeParse({ ...base, hints: ["a", "b"] }).success).toBe(true);
  });
  it("rejects sequence mode without expected.techniques", () => {
    expect(messages({ ...base, expected: { status: "ok" } })).toContain(
      "expected.techniques: A sequence clip needs expected.techniques",
    );
    expect(messages({ ...base, expected: { status: "ok", techniques: [] } })).toContain(
      "expected.techniques: A sequence clip needs expected.techniques",
    );
  });
  it("needs mode and case sequence together, and techniqueId SEQUENCE_ID", () => {
    expect(messages({ ...base, mode: "single" })).toContain('mode: A sequence case needs mode "sequence"');
    expect(messages({ ...base, case: "clean", expected: { status: "ok", scoreRange: [1, 2] } })).toContain(
      'case: Mode "sequence" needs case "sequence"',
    );
    expect(messages({ ...base, techniqueId: "curl_shot" })).toContain(`techniqueId: A sequence clip needs techniqueId "${SEQUENCE_ID}"`);
  });
});

describe("clipPasses for sequence clips", () => {
  const m = manifest();
  it("passes when expected is an ordered subsequence with at most one extra", () => {
    expect(clipPasses(m, [seq(["a", "x", "b", "c"]), seq(["a", "x", "b", "c"]), seq(["a", "x", "b", "c"])]).pass).toBe(true);
    expect(clipPasses(m, [seq(["a", "b", "c"])]).pass).toBe(true);
  });
  it("fails on wrong order, a missing technique, or too many extras", () => {
    expect(clipPasses(m, [seq(["a", "c", "b"])]).pass).toBe(false);
    expect(clipPasses(m, [seq(["a", "b"])]).pass).toBe(false);
    expect(clipPasses(m, [seq(["a", "x", "b", "y", "c"])]).pass).toBe(false);
  });
  it("needs most ok runs to pass", () => {
    const good = seq(["a", "b", "c"]);
    const bad = seq(["a", "b"]);
    expect(clipPasses(m, [good, good, bad]).pass).toBe(true);
    expect(clipPasses(m, [good, bad, bad]).pass).toBe(false);
  });
  it("checks scoreRange on the median overallScore and requires the majority status", () => {
    const r = manifest({ expected: { status: "ok", techniques: ["a"], scoreRange: [60, 80] } });
    expect(clipPasses(r, [seq(["a"], 70), seq(["a"], 72), seq(["a"], 10)])).toMatchObject({ pass: true, medianScore: 70 });
    expect(clipPasses(r, [seq(["a"], 90), seq(["a"], 95), seq(["a"], 10)]).pass).toBe(false);
    expect(clipPasses(m, [refilm, refilm, seq(["a", "b", "c"])])).toMatchObject({ pass: false, majorityStatus: "refilm" });
  });
  it("scores by the manifest mode, not the result shape (overallScore is also on sequence results)", () => {
    // Inside scoreRange, but the techniques are wrong: scoring it as a single result would pass it.
    const r = manifest({ expected: { status: "ok", techniques: ["a", "b"], scoreRange: [60, 80] } });
    const v = clipPasses(r, [seq(["c"], 70), seq(["c"], 70), seq(["c"], 70)]);
    expect(v.pass).toBe(false);
    expect(v.reasons.join(" ")).toMatch(/technique/);
  });
  it("a single-mode clip never scores a sequence result as a single one", () => {
    const s = ClipManifestSchema.parse({
      name: "c1", techniqueId: "curl_shot", level: "intermediate", mode: "single", case: "clean",
      expected: { status: "ok", scoreRange: [60, 80] },
    });
    // A sequence-shaped result has no improvements/contactAt; it must be skipped, not crash or pass.
    expect(clipPasses(s, [seq(["a"], 70)]).medianScore).toBeUndefined();
  });
});

describe("evalClip for sequence clips", () => {
  const config = { mainModel: "m", videoProcessing: "fixedFps" as const };
  it("runs sequence mode with the sequence id and hints, and reports both technique lists", async () => {
    const seen: unknown[] = [];
    const deps: EvalClipDeps = {
      runAnalysis: async (input) => {
        seen.push([input.mode, input.techniqueId, input.hints]);
        return { outcome: seq(["a", "b", "c"]), usage: { inputTokens: 0, outputTokens: 0 }, calls: 1, signals: { slowMoFactor: null, fps: null }, diagnostics: [] };
      },
      generate: vi.fn() as never,
      content: {} as never,
    };
    const row = await evalClip(manifest({ hints: ["a", "b"] }), { fileUri: "u", mimeType: "video/mp4" }, config, 2, deps);
    expect(seen[0]).toEqual(["sequence", SEQUENCE_ID, ["a", "b"]]);
    expect(row).toMatchObject({ pass: true, expectedTechniques: ["a", "b", "c"], detectedTechniques: ["a", "b", "c"] });
  });
});

describe("report", () => {
  it("shows expected and detected technique ids in order for sequence rows, and a dash otherwise", () => {
    const row = (name: string, over: Partial<ClipRow>): ClipRow => ({
      name, case: "clean", expectedStatus: "ok", majorityStatus: "ok", pass: true, reasons: [],
      analyses: 1, inputTokens: 0, outputTokens: 0, byModel: {}, ...over,
    });
    const md = renderMarkdown(
      [{
        label: "A", config: { mainModel: "m", videoProcessing: "fixedFps" }, runsPerClip: 1,
        clips: [
          row("s", { case: "sequence", expectedTechniques: ["a", "b"], detectedTechniques: ["a", "x", "b"] }),
          row("p", {}),
        ],
      }],
      new Date("2026-10-14T00:00:00Z"),
    );
    expect(md).toContain("Techniques (expected / got)");
    expect(md).toMatch(/^\| s \|.*\| a, b \/ a, x, b \|/m);
    expect(md).toMatch(/^\| p \|.*\| - \|/m);
  });
});
