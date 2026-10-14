import { describe, expect, it, vi } from "vitest";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import type { AnyOutcome } from "@/lib/engine/modes";
import { SHOT_ID } from "@/lib/shot/ids";
import { evalClip, type EvalClipDeps } from "@/scripts/eval/clip";
import { renderMarkdown, type ClipRow } from "@/scripts/eval/report";
import { clipPasses } from "@/scripts/eval/score";

const base = {
  name: "shot-1",
  techniqueId: SHOT_ID,
  level: "intermediate",
  mode: "shot",
  case: "shot",
  shot: { mode: "openplay", distanceM: 11 },
  expected: { status: "ok", zone: "TL", contactTime: 1.2, arrivalTime: 1.8 },
};
const manifest = (over: Record<string, unknown> = {}): ClipManifest => ClipManifestSchema.parse({ ...base, ...over });
const messages = (input: unknown): string[] => {
  const r = ClipManifestSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

const shot = (zone: string, contactTime: string, arrivalTime: string): AnyOutcome =>
  ({ status: "ok", result: { zone, contactTime, arrivalTime, shotQuality: 70 } }) as unknown as AnyOutcome;
const refilm = { status: "refilm", reason: "dark", filmingTips: [] } as unknown as AnyOutcome;

describe("shot manifest", () => {
  it("accepts a shot manifest, distance optional, and defaults toleranceSec to 0.1", () => {
    expect(manifest().expected.toleranceSec).toBe(0.1);
    expect(ClipManifestSchema.safeParse({ ...base, shot: { mode: "penalty" } }).success).toBe(true);
    expect(manifest({ expected: { status: "ok", toleranceSec: 0.25 } }).expected.toleranceSec).toBe(0.25);
  });
  it("accepts a distance only in the route's range, 2.7 to 46 m", () => {
    const ok = (distanceM: number) => ClipManifestSchema.safeParse({ ...base, shot: { mode: "openplay", distanceM } }).success;
    expect(ok(2.7)).toBe(true);
    expect(ok(46)).toBe(true);
    expect(ok(2.6)).toBe(false);
    expect(ok(46.1)).toBe(false);
  });
  it("needs the shot block, techniqueId SHOT_ID and mode/case shot together", () => {
    const { shot: _omit, ...noShot } = base;
    expect(messages(noShot)).toContain('shot: A shot clip needs shot: { mode, distanceM? }');
    expect(messages({ ...base, techniqueId: "curl_shot" })).toContain(`techniqueId: A shot clip needs techniqueId "${SHOT_ID}"`);
    expect(messages({ ...base, mode: "single" })).toContain('mode: A shot case needs mode "shot"');
    expect(messages({ ...base, case: "clean", expected: { status: "ok", scoreRange: [1, 2] } })).toContain(
      'case: Mode "shot" needs case "shot" or "poor_filming"',
    );
  });
  it("allows a poor_filming shot clip that expects refilm", () => {
    expect(ClipManifestSchema.safeParse({ ...base, case: "poor_filming", expected: { status: "refilm" } }).success).toBe(true);
  });
  it("rejects a bad zone, a bad shot mode, and negative times", () => {
    expect(ClipManifestSchema.safeParse({ ...base, expected: { status: "ok", zone: "XX" } }).success).toBe(false);
    expect(ClipManifestSchema.safeParse({ ...base, shot: { mode: "corner" } }).success).toBe(false);
    expect(ClipManifestSchema.safeParse({ ...base, expected: { status: "ok", contactTime: -1 } }).success).toBe(false);
  });
});

describe("clipPasses for shot clips", () => {
  const m = manifest();
  it("passes when the zone matches and both times are within the tolerance", () => {
    const v = clipPasses(m, [shot("TL", "0:01.2", "0:01.9"), shot("TL", "0:01.3", "0:01.8"), shot("TL", "0:01.1", "0:01.7")]);
    expect(v).toMatchObject({ pass: true, zone: "TL" });
    expect(v.contactErrorSec).toBeCloseTo(0.1, 9);
    expect(v.arrivalErrorSec).toBeCloseTo(0.1, 9);
    expect(v.contactSec).toBeCloseTo(1.2, 9);
    expect(v.arrivalSec).toBeCloseTo(1.8, 9);
  });
  it("fails on a wrong zone or a time outside the tolerance", () => {
    expect(clipPasses(m, [shot("TR", "0:01.2", "0:01.8")]).pass).toBe(false);
    expect(clipPasses(m, [shot("TL", "0:01.5", "0:01.8")]).pass).toBe(false);
    expect(clipPasses(m, [shot("TL", "0:01.2", "0:02.1")]).pass).toBe(false);
    expect(clipPasses(m, [shot("TL", "garbage", "0:01.8")]).pass).toBe(false);
  });
  it("skips checks the manifest does not give", () => {
    const z = manifest({ expected: { status: "ok", zone: "miss_high" } });
    expect(clipPasses(z, [shot("miss_high", "0:09.0", "0:09.9")]).pass).toBe(true);
    const t = manifest({ expected: { status: "ok", contactTime: 1.2, toleranceSec: 0.5 } });
    expect(clipPasses(t, [shot("BR", "0:01.6", "x")]).pass).toBe(true);
  });
  it("needs most ok runs to pass and the majority status to match", () => {
    const good = shot("TL", "0:01.2", "0:01.8");
    const bad = shot("BR", "0:01.2", "0:01.8");
    expect(clipPasses(m, [good, good, bad]).pass).toBe(true);
    expect(clipPasses(m, [good, bad, bad])).toMatchObject({ pass: false, zone: "BR" });
    expect(clipPasses(m, [refilm, refilm, good])).toMatchObject({ pass: false, majorityStatus: "refilm" });
  });
});

describe("evalClip for shot clips", () => {
  const config = { mainModel: "m", videoProcessing: "fixedFps" as const };
  it("runs shot mode with the shot block (null distance when absent) and reports zone and timing", async () => {
    const seen: unknown[] = [];
    const deps: EvalClipDeps = {
      runAnalysis: async (input) => {
        seen.push([input.mode, input.techniqueId, input.shot]);
        return { outcome: shot("TL", "0:01.3", "0:01.8"), usage: { inputTokens: 0, outputTokens: 0 }, calls: 1, signals: { slowMoFactor: null, fps: null }, diagnostics: [] };
      },
      generate: vi.fn() as never,
      content: {} as never,
    };
    const row = await evalClip(manifest({ shot: { mode: "penalty" } }), { fileUri: "u", mimeType: "video/mp4" }, config, 1, deps);
    expect(seen[0]).toEqual(["shot", SHOT_ID, { mode: "penalty", distanceM: null }]);
    expect(row).toMatchObject({ expectedZone: "TL", zone: "TL" });
    expect(row.contactSec).toBeCloseTo(1.3, 9);
  });
});

describe("report for shot rows", () => {
  it("shows Zone (expected / got) and the timing errors, and dashes otherwise", () => {
    const row = (name: string, over: Partial<ClipRow>): ClipRow => ({
      name, case: "clean", expectedStatus: "ok", majorityStatus: "ok", pass: true, reasons: [],
      analyses: 1, inputTokens: 0, outputTokens: 0, byModel: {}, ...over,
    });
    const md = renderMarkdown(
      [{
        label: "A", config: { mainModel: "m", videoProcessing: "fixedFps" }, runsPerClip: 1,
        clips: [
          row("s", { case: "shot", expectedZone: "TL", zone: "TR", contactErrorSec: 0.04, arrivalErrorSec: 0.2 }),
          row("p", {}),
        ],
      }],
      new Date("2026-10-14T00:00:00Z"),
    );
    expect(md).toContain("Zone (expected / got)");
    expect(md).toContain("Timing error (contact / arrival)");
    expect(md).toMatch(/^\| s \|.*\| TL \/ TR \| 0\.04 s \/ 0\.20 s \|/m);
    expect(md).toMatch(/^\| p \|.*\| - \| - \|/m);
  });
});
