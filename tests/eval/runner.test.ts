import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { COMPARE_CONFIGS, configLabel, parseArgs } from "@/scripts/eval/args";
import { estimateCost, renderMarkdown, summarize, writeReport, type ClipRow, type ConfigRun } from "@/scripts/eval/report";
import { baselineMedian, clipPasses } from "@/scripts/eval/score";
import { ensureUpload, needsUpload } from "@/scripts/eval/uploads";

const manifest = (over: Record<string, unknown>): ClipManifest =>
  ClipManifestSchema.parse({
    name: "c1",
    techniqueId: "curl_shot",
    level: "intermediate",
    mode: "single",
    case: "clean",
    expected: { status: "ok", scoreRange: [60, 80] },
    ...over,
  });

const ok = (score: number, issue = "", contactAt = "0:02"): AnalysisOutcome =>
  ({
    status: "ok",
    result: { overallScore: score, contactAt, improvements: [{ phase: "", issue, fix: "", proComparison: "", timestamp: "" }] },
  }) as unknown as AnalysisOutcome;
const refilm = { status: "refilm", reason: "dark", filmingTips: [] } as unknown as AnalysisOutcome;
const wrong = { status: "wrongTechnique", detected: "x", reason: "y", confidence: 90 } as AnalysisOutcome;
const err = { status: "error", message: "boom" } as AnalysisOutcome;

describe("parseArgs", () => {
  it("defaults to the engine config with 3 runs", () => {
    const a = parseArgs([]);
    expect(a.runs).toBe(3);
    expect(a.configs).toEqual([{ mainModel: "gemini-3.8-flash", videoProcessing: "fixedFps" }]);
    expect(a.only).toBeUndefined();
  });
  it("--compare yields configs A, B, C in order", () => {
    const a = parseArgs(["--compare"]);
    expect(a.configs).toEqual(COMPARE_CONFIGS);
    expect(a.configs.map((c) => `${c.mainModel}/${c.videoProcessing}`)).toEqual([
      "gemini-3.8-flash/fixedFps",
      "gemini-3.8-flash/agentic",
      "gemini-3.1-pro-preview/fixedFps",
    ]);
    expect(configLabel(a.configs[0], 0)).toBe("A-gemini-3.8-flash-fixedFps");
  });
  it("--model alone keeps the default video mode; --model and --video combine", () => {
    expect(parseArgs(["--model", "m1"]).configs).toEqual([{ mainModel: "m1", videoProcessing: "fixedFps" }]);
    expect(parseArgs(["--model", "m1", "--video", "agentic"]).configs).toEqual([
      { mainModel: "m1", videoProcessing: "agentic" },
    ]);
  });
  it("parses --runs and --only, and rejects bad input", () => {
    const a = parseArgs(["--runs", "5", "--only", "a,b"]);
    expect(a.runs).toBe(5);
    expect(a.only).toEqual(["a", "b"]);
    expect(() => parseArgs(["--runs", "0"])).toThrow(/positive integer/);
    expect(() => parseArgs(["--video", "x"])).toThrow(/fixedFps or agentic/);
    expect(() => parseArgs(["--bogus"])).toThrow(/Unknown argument/);
    expect(() => parseArgs(["--compare", "--model", "m"])).toThrow(/cannot be combined/);
  });
});

describe("clipPasses", () => {
  it("clean: median score must sit in scoreRange", () => {
    const m = manifest({});
    expect(clipPasses(m, [ok(70), ok(72), ok(10)])).toMatchObject({ pass: true, medianScore: 70 });
    const r = clipPasses(m, [ok(90), ok(95), ok(10)]);
    expect(r.pass).toBe(false);
    expect(r.reasons[0]).toMatch(/median score 90 outside 60-80/);
  });
  it("even number of ok runs: the median run is the one nearest the median, ties to the lower score", () => {
    const m = manifest({ case: "fault", expected: { status: "ok", mustMention: ["low"] } });
    // scores 60 and 70 -> median 65; both equally near, so the lower (60) run is used
    expect(clipPasses(m, [ok(70, "x"), ok(60, "low run")]).pass).toBe(true);
    expect(clipPasses(m, [ok(70, "low run"), ok(60, "x")]).pass).toBe(false);
  });
  it("fault: passes only when the median run mentions the term (case-insensitive)", () => {
    const m = manifest({ case: "fault", expected: { status: "ok", mustMention: ["plant foot"] } });
    expect(clipPasses(m, [ok(50, "Your PLANT FOOT is too far"), ok(55, "x"), ok(60, "x")]).pass).toBe(false);
    expect(clipPasses(m, [ok(40, "x"), ok(50, "Plant foot too far"), ok(60, "x")]).pass).toBe(true);
  });
  it("majority status: 2 of 3 refilm is refilm; a three-way split has no majority", () => {
    const m = manifest({ case: "poor_filming", expected: { status: "refilm" } });
    expect(clipPasses(m, [refilm, refilm, ok(50)])).toMatchObject({ pass: true, majorityStatus: "refilm" });
    const tie = clipPasses(m, [ok(50), refilm, err]);
    expect(tie).toMatchObject({ pass: false, majorityStatus: null });
    expect(tie.reasons).toEqual(["no majority status"]);
  });
  it("wrong_technique matches on status", () => {
    const m = manifest({ case: "wrong_technique", expected: { status: "wrongTechnique" } });
    expect(clipPasses(m, [wrong, wrong, err]).pass).toBe(true);
    expect(clipPasses(m, [ok(50), ok(50), wrong]).pass).toBe(false);
  });
  it("slow_motion needs the pre-check to fire in the majority of runs", () => {
    const m = manifest({ case: "slow_motion", expected: { status: "ok", slowMotion: true } });
    const outs = [ok(50), ok(50), ok(50)];
    expect(clipPasses(m, outs, [{ slowMoFactor: 4 }, { slowMoFactor: 4 }, { slowMoFactor: null }]).pass).toBe(true);
    expect(clipPasses(m, outs, [{ slowMoFactor: 4 }, { slowMoFactor: null }, { slowMoFactor: null }]).pass).toBe(false);
  });
  describe("consistency", () => {
    const m = manifest({ case: "consistency", mode: "consistency", expected: { status: "ok", reps: 4, scoreRange: [60, 80] } });
    const con = (reps: number, sessionScore = 70): AnalysisOutcome =>
      ({ status: "ok", result: { repsDetected: reps, sessionScore } }) as unknown as AnalysisOutcome;
    it("passes on majority status and median reps equal to expected.reps", () => {
      expect(clipPasses(m, [con(4), con(4), con(3)])).toMatchObject({ pass: true, medianReps: 4, medianScore: 70 });
    });
    it("fails when the median reps differ", () => {
      const r = clipPasses(m, [con(3), con(3), con(4)]);
      expect(r).toMatchObject({ pass: false, medianReps: 3 });
      expect(r.reasons).toEqual(["median reps 3, expected 4"]);
    });
    it("fails an even number of ok runs that gives a half-rep median", () => {
      const error = { status: "error", message: "boom" } as unknown as AnalysisOutcome;
      const r = clipPasses(m, [con(4), con(3), error]);
      expect(r).toMatchObject({ pass: false, medianReps: 3.5 });
      expect(r.reasons).toEqual(["median reps 3.5, expected 4"]);
    });
    it("checks scoreRange on the median sessionScore", () => {
      const r = clipPasses(m, [con(4, 90), con(4, 95), con(4, 10)]);
      expect(r.pass).toBe(false);
      expect(r.reasons).toEqual(["median score 90 outside 60-80"]);
    });
    it("uses only ok runs for the median and fails on a wrong majority status", () => {
      expect(clipPasses(m, [con(4), con(4), err]).pass).toBe(true);
      expect(clipPasses(m, [refilm, refilm, con(4)]).reasons[0]).toBe("expected status ok, got refilm");
    });
  });
  it("contact hit is within 0.3 s of expected.contactAt", () => {
    const m = manifest({ expected: { status: "ok", scoreRange: [0, 100], contactAt: 2 } });
    expect(clipPasses(m, [ok(50, "", "0:02")]).contactHit).toBe(true);
    expect(clipPasses(m, [ok(50, "", "0:03")]).contactHit).toBe(false);
    expect(clipPasses(manifest({}), [ok(50)]).contactHit).toBeUndefined();
  });
  it("reads decisecond contact timestamps and counts an unparseable one as a miss", () => {
    const m = manifest({ expected: { status: "ok", scoreRange: [0, 100], contactAt: 2.2 } });
    expect(clipPasses(m, [ok(50, "", "0:02.4")]).contactHit).toBe(true);
    expect(clipPasses(m, [ok(50, "", "0:02.6")]).contactHit).toBe(false);
    expect(clipPasses(m, [ok(50, "", "junk")]).contactHit).toBe(false);
    expect(clipPasses(m, [ok(50, "", "0:02.45")]).contactHit).toBe(false);
  });
});

describe("baselineMedian", () => {
  const b = (runs: { status: string; score?: number }[] | undefined) =>
    manifest(runs ? { baseline: { runs, recordedAt: "2026-10-01" } } : {});
  it("ignores score-less runs, averages the middle pair, and is undefined without scores", () => {
    expect(baselineMedian(b([{ status: "ok", score: 60 }, { status: "refilm" }, { status: "ok", score: 80 }]))).toBe(70);
    expect(baselineMedian(b([{ status: "ok", score: 50 }, { status: "ok", score: 60 }, { status: "ok", score: 90 }, { status: "ok", score: 70 }]))).toBe(65);
    expect(baselineMedian(b([{ status: "refilm" }]))).toBeUndefined();
    expect(baselineMedian(b(undefined))).toBeUndefined();
  });
});

describe("needsUpload", () => {
  const now = new Date("2026-10-08T12:00:00Z");
  const ago = (ms: number) => ({ uploadedAt: new Date(now.getTime() - ms).toISOString() });
  const H = 3600_000;
  it("is true when missing or older than 47 h, false otherwise", () => {
    expect(needsUpload(undefined, now)).toBe(true);
    expect(needsUpload(ago(47 * H + 60_000), now)).toBe(true);
    expect(needsUpload(ago(46 * H), now)).toBe(false);
  });
  it("is true for a future uploadedAt and when expiresAt is within 2 h", () => {
    expect(needsUpload(ago(-H), now)).toBe(true);
    const at = new Date(now.getTime() - H).toISOString();
    const exp = (ms: number) => new Date(now.getTime() + ms).toISOString();
    expect(needsUpload({ uploadedAt: at, expiresAt: exp(H) }, now)).toBe(true);
    expect(needsUpload({ uploadedAt: at, expiresAt: exp(3 * H) }, now)).toBe(false);
  });
});

describe("ensureUpload", () => {
  it("reuses a fresh cache entry, re-uploads when the file size changed", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-up-"));
    const video = path.join(dir, "clip.mp4");
    const cacheFile = path.join(dir, "uploads.json");
    fs.writeFileSync(video, "12345");
    const upload = vi.fn(async () => ({ ok: true as const, fileUri: "uri-1", mimeType: "video/mp4", expiresAt: "2026-10-10T00:00:00Z" }));
    const now = new Date("2026-10-08T12:00:00Z");
    const cache = {};
    expect(await ensureUpload("c1", video, cache, { now, upload, cacheFile })).toEqual({ fileUri: "uri-1", mimeType: "video/mp4" });
    await ensureUpload("c1", video, cache, { now, upload, cacheFile });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fs.readFileSync(cacheFile, "utf8")).c1).toMatchObject({ fileUri: "uri-1", bytes: 5 });
    fs.writeFileSync(video, "1234567");
    await ensureUpload("c1", video, cache, { now, upload, cacheFile });
    expect(upload).toHaveBeenCalledTimes(2);
  });
  it("uploads .mov clips as video/quicktime", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-up-"));
    const video = path.join(dir, "clip.mov");
    fs.writeFileSync(video, "12345");
    const upload = vi.fn(async (_body: unknown, _meta: { bytes: number; mimeType: string }) => ({ ok: true as const, fileUri: "u", mimeType: "video/quicktime", expiresAt: "2026-10-10T00:00:00Z" }));
    await ensureUpload("m1", video, {}, { now: new Date("2026-10-08T12:00:00Z"), upload, cacheFile: path.join(dir, "c.json") });
    expect(upload.mock.calls[0][1]).toEqual({ bytes: 5, mimeType: "video/quicktime" });
  });
  it("re-uploads an entry older than 47 h or expiring within 2 h, and stores expiresAt", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-up-"));
    const video = path.join(dir, "clip.mp4");
    const cacheFile = path.join(dir, "uploads.json");
    fs.writeFileSync(video, "12345");
    const upload = vi.fn(async () => ({ ok: true as const, fileUri: "new", mimeType: "video/mp4", expiresAt: "2026-10-10T00:00:00Z" }));
    const now = new Date("2026-10-08T12:00:00Z");
    const entry = (uploadedAt: string, expiresAt?: string) => ({ fileUri: "old", mimeType: "video/mp4", uploadedAt, expiresAt, bytes: 5 });
    const old = { c: entry("2026-10-06T10:00:00Z") };
    expect(await ensureUpload("c", video, old, { now, upload, cacheFile })).toMatchObject({ fileUri: "new" });
    const soon = { c: entry("2026-10-08T11:00:00Z", "2026-10-08T13:00:00Z") };
    expect(await ensureUpload("c", video, soon, { now, upload, cacheFile })).toMatchObject({ fileUri: "new" });
    expect(soon.c.expiresAt).toBe("2026-10-10T00:00:00Z");
    expect(upload).toHaveBeenCalledTimes(2);
  });
  it("returns the error message when the upload fails", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-up-"));
    const video = path.join(dir, "clip.mp4");
    fs.writeFileSync(video, "1");
    const upload = vi.fn(async () => ({ ok: false as const, message: "nope" }));
    expect(await ensureUpload("c", video, {}, { upload, cacheFile: path.join(dir, "u.json") })).toEqual({ error: "nope" });
  });
});

describe("report", () => {
  const row = (name: string, over: Partial<ClipRow> = {}, model = "gemini-3.8-flash"): ClipRow => ({
    name,
    case: "clean",
    expectedStatus: "ok",
    majorityStatus: "ok",
    medianScore: 70,
    baselineMedian: 65,
    pass: true,
    reasons: [],
    analyses: 3,
    inputTokens: 300_000,
    outputTokens: 30_000,
    byModel: { [model]: { in: 300_000, out: 30_000 } },
    ...over,
  });
  const run = (label: string, mainModel: string): ConfigRun => ({
    label,
    config: { mainModel, videoProcessing: "fixedFps" },
    runsPerClip: 3,
    clips: [
      row("a", {}, mainModel),
      row("b", { case: "poor_filming", expectedStatus: "refilm", majorityStatus: "refilm", pass: true, contactHit: true }, mainModel),
      row("c", { case: "wrong_technique", pass: false, reasons: ["expected status wrongTechnique, got ok"] }, mainModel),
      row("d", { case: "consistency", expectedReps: 4, medianReps: 4 }, mainModel),
    ],
  });
  const at = new Date("2026-10-08T12:34:56.000Z");

  it("summarizes counts, accuracies and cost per analysis", () => {
    const s = summarize(run("A-x", "gemini-3.8-flash"));
    expect(s).toMatchObject({ passed: 3, failed: 1, refilmAccuracy: "1/1", wrongTechniqueAccuracy: "0/1", contactHits: "1/1" });
    // per analysis: (300000*0.75 + 30000*3.75)/1e6 / 3 per clip, same across clips
    expect(s.costPerAnalysis).toBeCloseTo((0.225 + 0.1125) / 3, 6);
  });
  it("prices pre-check and main tokens at each model's own rate", () => {
    // 1M in / 1M out on flash-lite (0.30 / 2.50) + 1M in / 1M out on pro (2 / 12) = 16.8
    expect(estimateCost({ "gemini-3.5-flash-lite": { in: 1e6, out: 1e6 }, "gemini-3.1-pro-preview": { in: 1e6, out: 1e6 } })).toBeCloseTo(16.8, 6);
    expect(estimateCost({ "gemini-3.8-flash": { in: 1e6, out: 0 }, mystery: { in: 1, out: 0 } })).toBeNull();
  });
  it("markdown has one row per clip per config, a cost column and a comparison table", () => {
    const md = renderMarkdown([run("A-gemini-3.8-flash-fixedFps", "gemini-3.8-flash"), run("C-unknown", "mystery")], at);
    expect(md.match(/^\| [abcd] \|/gm)).toHaveLength(8);
    expect(md).toContain("Cost/analysis");
    expect(md).toContain("## Comparison");
    expect(md).toContain("n/a"); // unknown model price
    expect(md).toContain("Summary: 3 passed, 1 failed;");
    expect(md).toContain("| Reps |");
    expect(md).toMatch(/^\| d \|.*\| 4 \/ 4 \|/m);
    expect(md).toMatch(/^\| a \|.*\| - \|/m);
  });
  it("writes json and md named by timestamp and label, colons replaced", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-rep-"));
    const one = writeReport([run("A-gemini-3.8-flash-fixedFps", "gemini-3.8-flash")], dir, at);
    expect(path.basename(one.jsonPath)).toBe("2026-10-08T12-34-56.000Z--A-gemini-3.8-flash-fixedFps.json");
    expect(path.basename(one.mdPath)).toBe("2026-10-08T12-34-56.000Z--A-gemini-3.8-flash-fixedFps.md");
    expect(JSON.parse(fs.readFileSync(one.jsonPath, "utf8")).runs[0].summary.passed).toBe(3);
    const many = writeReport([run("A", "gemini-3.8-flash"), run("B", "gemini-3.8-flash")], dir, at);
    expect(path.basename(many.mdPath)).toContain("--compare.md");
  });
});

describe("manifest additions", () => {
  const base = {
    name: "c1",
    techniqueId: "curl_shot",
    level: "intermediate",
    mode: "single",
    case: "clean",
    expected: { status: "ok", scoreRange: [60, 80] },
  };
  it("keeps existing manifests valid and accepts contactAt and durationSec", () => {
    expect(ClipManifestSchema.safeParse(base).success).toBe(true);
    const r = ClipManifestSchema.safeParse({ ...base, durationSec: 8.5, expected: { ...base.expected, contactAt: 2.4 } });
    expect(r.success).toBe(true);
  });
  it("rejects a non-positive durationSec and a negative contactAt", () => {
    expect(ClipManifestSchema.safeParse({ ...base, durationSec: 0 }).success).toBe(false);
    expect(ClipManifestSchema.safeParse({ ...base, expected: { ...base.expected, contactAt: -1 } }).success).toBe(false);
  });
});
