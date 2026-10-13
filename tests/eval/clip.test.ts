import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { evalClip, loadManifests, type EvalClipDeps } from "@/scripts/eval/clip";
import { estimateCost, summarize } from "@/scripts/eval/report";

const manifest = (over: Record<string, unknown> = {}): ClipManifest =>
  ClipManifestSchema.parse({
    name: "c1",
    techniqueId: "curl_shot",
    level: "intermediate",
    mode: "single",
    case: "clean",
    expected: { status: "ok", scoreRange: [0, 100] },
    ...over,
  });

const okOutcome = (score: number): AnalysisOutcome =>
  ({ status: "ok", result: { overallScore: score, contactAt: "0:01", improvements: [] } }) as unknown as AnalysisOutcome;
const upload = { fileUri: "u", mimeType: "video/mp4" };
const config = { mainModel: "gemini-3.1-pro-preview", videoProcessing: "fixedFps" as const };
const signals = { slowMoFactor: null, fps: null };

function deps(run: EvalClipDeps["runAnalysis"]): EvalClipDeps {
  return {
    runAnalysis: run,
    generate: vi.fn(async () => ({ ok: true, value: {}, usage: { inputTokens: 1000, outputTokens: 100 } })) as never,
    content: {} as never,
  };
}

describe("evalClip", () => {
  it("tallies tokens per model and prices each at its own rate", async () => {
    const run: EvalClipDeps["runAnalysis"] = async (_input, d) => {
      await d.generate({ model: d.config.precheck.id } as never);
      await d.generate({ model: d.config.main.id } as never);
      return { outcome: okOutcome(70), usage: { inputTokens: 2000, outputTokens: 200 }, calls: 2, signals, diagnostics: [] };
    };
    const row = await evalClip(manifest(), upload, config, 2, deps(run));
    expect(row.byModel).toEqual({
      [ENGINE_CONFIG.precheck.id]: { in: 2000, out: 200 },
      "gemini-3.1-pro-preview": { in: 2000, out: 200 },
    });
    expect(row.analyses).toBe(2);
    const cost = estimateCost(row.byModel)!;
    expect(cost).toBeCloseTo((2000 * 0.3 + 200 * 2.5 + 2000 * 2 + 200 * 12) / 1e6, 9);
    const s = summarize({ label: "C", config, runsPerClip: 2, clips: [row] });
    expect(s.costPerAnalysis).toBeCloseTo(cost / 2, 9);
  });

  it("keeps going when an analysis throws, and excludes crashed runs from analyses", async () => {
    let n = 0;
    const run: EvalClipDeps["runAnalysis"] = async () => {
      if (n++ === 0) throw new Error("kaboom");
      return { outcome: okOutcome(70), usage: { inputTokens: 0, outputTokens: 0 }, calls: 1, signals, diagnostics: [] };
    };
    const row = await evalClip(manifest(), upload, config, 3, deps(run));
    expect(n).toBe(3);
    expect(row).toMatchObject({ pass: true, majorityStatus: "ok", analyses: 2, crashed: 1 });
    const allCrash = await evalClip(
      manifest(),
      upload,
      config,
      2,
      deps(async () => {
        throw new Error("x");
      }),
    );
    expect(allCrash.pass).toBe(false);
    expect(allCrash.reasons.join(" ")).toContain("errors: x");
  });

  it("appends run diagnostics to the row's reasons", async () => {
    const agentic = "http Gemini request failed (400): Unknown name \"mediaProcessing\"";
    const run: EvalClipDeps["runAnalysis"] = async () => ({
      outcome: { status: "error", message: "The analysis service had a problem. Try again." },
      usage: { inputTokens: 0, outputTokens: 0 },
      calls: 4,
      signals,
      diagnostics: ["slowMo: http boom", agentic],
    });
    const row = await evalClip(manifest(), upload, config, 2, deps(run));
    expect(row.reasons).toContain(`diagnostics: slowMo: http boom; ${agentic}`);
  });

  it("runs consistency clips in consistency mode and scores them by median reps", async () => {
    const consistent = (reps: number, sessionScore = 70): AnalysisOutcome =>
      ({ status: "ok", result: { repsDetected: reps, sessionScore } }) as unknown as AnalysisOutcome;
    const m = manifest({ case: "consistency", mode: "consistency", expected: { status: "ok", reps: 4 } });
    const seen: string[] = [];
    const sequence = (reps: number[]): EvalClipDeps["runAnalysis"] => {
      let n = 0;
      return async (input) => {
        seen.push(input.mode);
        return { outcome: consistent(reps[n++]), usage: { inputTokens: 0, outputTokens: 0 }, calls: 1, signals, diagnostics: [] };
      };
    };
    const pass = await evalClip(m, upload, config, 3, deps(sequence([4, 4, 3])));
    expect(seen).toEqual(["consistency", "consistency", "consistency"]);
    expect(pass).toMatchObject({ pass: true, expectedReps: 4, medianReps: 4, analyses: 3 });
    const fail = await evalClip(m, upload, config, 3, deps(sequence([3, 3, 4])));
    expect(fail).toMatchObject({ pass: false, expectedReps: 4, medianReps: 3 });
    expect(fail.reasons[0]).toMatch(/median reps 3, expected 4/);
  });

  it("records an upload failure as a failed row", async () => {
    const row = await evalClip(manifest(), { error: "nope" }, config, 3, deps(vi.fn() as never));
    expect(row).toMatchObject({ pass: false, majorityStatus: "error" });
    expect(row.reasons[0]).toContain("nope");
  });
});

describe("loadManifests", () => {
  it("skips a bad manifest with its first issue and keeps the rest", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-clips-"));
    const write = (name: string, body: unknown) => {
      fs.mkdirSync(path.join(dir, name));
      fs.writeFileSync(path.join(dir, name, "manifest.json"), typeof body === "string" ? body : JSON.stringify(body));
    };
    write("good", { ...manifest(), name: "good" });
    write("bad", { ...manifest(), name: "bad", expected: { status: "ok" } });
    write("broken", "{not json");
    const { clips, bad } = loadManifests(undefined, dir);
    expect(clips.map((c) => c.manifest.name)).toEqual(["good"]);
    expect(bad.map((b) => b.name).sort()).toEqual(["bad", "broken"]);
    expect(bad.find((b) => b.name === "bad")!.message).toBe("expected.scoreRange: A clean clip needs an expected scoreRange");
  });

  it("uses clip.mov when there is no clip.mp4", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-clips-"));
    for (const [name, file] of [["mov", "clip.mov"], ["mp4", "clip.mp4"], ["none", null]] as const) {
      fs.mkdirSync(path.join(dir, name));
      fs.writeFileSync(path.join(dir, name, "manifest.json"), JSON.stringify({ ...manifest(), name }));
      if (file) fs.writeFileSync(path.join(dir, name, file), "x");
    }
    const byName = Object.fromEntries(loadManifests(undefined, dir).clips.map((c) => [c.manifest.name, path.basename(c.video)]));
    expect(byName).toEqual({ mov: "clip.mov", mp4: "clip.mp4", none: "clip.mp4" });
  });
});
