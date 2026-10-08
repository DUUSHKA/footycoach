import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { COMPARE_CONFIGS, configLabel, parseArgs } from "@/scripts/eval/args";
import { renderMarkdown, summarize, writeReport, type ClipRow, type ConfigRun } from "@/scripts/eval/report";
import { clipPasses, parseTimestamp } from "@/scripts/eval/score";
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
  it("consistency is skipped, neither pass nor fail", () => {
    const m = manifest({ case: "consistency", mode: "consistency", expected: { status: "ok", reps: 5 } });
    expect(clipPasses(m, [ok(50)])).toMatchObject({
      pass: false,
      skipped: true,
      reasons: ["reps not evaluated until phase 3"],
    });
  });
  it("contact hit is within 0.3 s of expected.contactAt", () => {
    const m = manifest({ expected: { status: "ok", scoreRange: [0, 100], contactAt: 2 } });
    expect(clipPasses(m, [ok(50, "", "0:02")]).contactHit).toBe(true);
    expect(clipPasses(m, [ok(50, "", "0:03")]).contactHit).toBe(false);
    expect(clipPasses(manifest({}), [ok(50)]).contactHit).toBeUndefined();
    expect(parseTimestamp("1:05")).toBe(65);
    expect(parseTimestamp("junk")).toBeNaN();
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
});

describe("ensureUpload", () => {
  it("reuses a fresh cache entry, re-uploads when the file size changed", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-up-"));
    const video = path.join(dir, "clip.mp4");
    const cacheFile = path.join(dir, "uploads.json");
    fs.writeFileSync(video, "12345");
    const upload = vi.fn(async () => ({ ok: true as const, fileUri: "uri-1", mimeType: "video/mp4", expiresAt: "x" }));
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
  it("returns the error message when the upload fails", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-up-"));
    const video = path.join(dir, "clip.mp4");
    fs.writeFileSync(video, "1");
    const upload = vi.fn(async () => ({ ok: false as const, message: "nope" }));
    expect(await ensureUpload("c", video, {}, { upload, cacheFile: path.join(dir, "u.json") })).toEqual({ error: "nope" });
  });
});

describe("report", () => {
  const row = (name: string, over: Partial<ClipRow> = {}): ClipRow => ({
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
    ...over,
  });
  const run = (label: string, mainModel: string): ConfigRun => ({
    label,
    config: { mainModel, videoProcessing: "fixedFps" },
    runsPerClip: 3,
    clips: [
      row("a"),
      row("b", { case: "poor_filming", expectedStatus: "refilm", majorityStatus: "refilm", pass: true, contactHit: true }),
      row("c", { case: "wrong_technique", pass: false, reasons: ["expected status wrongTechnique, got ok"] }),
      row("d", { case: "consistency", pass: false, skipped: true, reasons: ["reps not evaluated until phase 3"] }),
    ],
  });
  const at = new Date("2026-10-08T12:34:56.000Z");

  it("summarizes counts, accuracies and cost per analysis", () => {
    const s = summarize(run("A-x", "gemini-3.8-flash"));
    expect(s).toMatchObject({ passed: 2, failed: 1, skipped: 1, refilmAccuracy: "1/1", wrongTechniqueAccuracy: "0/1", contactHits: "1/1" });
    // per analysis: (300000*0.75 + 30000*3.75)/1e6 / 3 per clip, same across clips
    expect(s.costPerAnalysis).toBeCloseTo((0.225 + 0.1125) / 3, 6);
  });
  it("markdown has one row per clip per config, a cost column and a comparison table", () => {
    const md = renderMarkdown([run("A-gemini-3.8-flash-fixedFps", "gemini-3.8-flash"), run("C-unknown", "mystery")], at);
    expect(md.match(/^\| [abcd] \|/gm)).toHaveLength(8);
    expect(md).toContain("Cost/analysis");
    expect(md).toContain("## Comparison");
    expect(md).toContain("n/a"); // unknown model price
    expect(md).toContain("Summary: 2 passed, 1 failed, 1 skipped");
  });
  it("writes json and md named by timestamp and label, colons replaced", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-rep-"));
    const one = writeReport([run("A-gemini-3.8-flash-fixedFps", "gemini-3.8-flash")], dir, at);
    expect(path.basename(one.jsonPath)).toBe("2026-10-08T12-34-56.000Z--A-gemini-3.8-flash-fixedFps.json");
    expect(path.basename(one.mdPath)).toBe("2026-10-08T12-34-56.000Z--A-gemini-3.8-flash-fixedFps.md");
    expect(JSON.parse(fs.readFileSync(one.jsonPath, "utf8")).runs[0].summary.passed).toBe(2);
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
