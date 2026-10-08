import { describe, expect, it } from "vitest";
import { ClipManifestSchema } from "@/eval/manifest.schema";

const base = {
  name: "curl-clean-1",
  techniqueId: "curl_shot",
  level: "intermediate",
  mode: "single",
  case: "clean",
  expected: { status: "ok", scoreRange: [60, 80] },
};

function messages(input: unknown): string[] {
  const r = ClipManifestSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
}

describe("ClipManifestSchema", () => {
  it("accepts a valid clean manifest", () => {
    expect(ClipManifestSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a clean manifest without scoreRange", () => {
    const m = messages({ ...base, expected: { status: "ok" } });
    expect(m).toContain("expected.scoreRange: A clean clip needs an expected scoreRange");
  });

  it("rejects a fault manifest without mustMention", () => {
    const m = messages({
      ...base,
      case: "fault",
      expected: { status: "ok", scoreRange: [30, 50] },
    });
    expect(m).toContain("expected.mustMention: A fault clip needs at least one mustMention entry");
  });

  it("accepts a fault manifest with mustMention", () => {
    const r = ClipManifestSchema.safeParse({
      ...base,
      case: "fault",
      expected: { status: "ok", mustMention: ["plant foot"] },
    });
    expect(r.success).toBe(true);
  });

  it("rejects a consistency manifest without reps", () => {
    const m = messages({
      ...base,
      mode: "consistency",
      case: "consistency",
      expected: { status: "ok", scoreRange: [50, 70] },
    });
    expect(m).toContain("expected.reps: A consistency clip needs expected.reps");
  });

  it("rejects a scoreRange with min above max", () => {
    const m = messages({ ...base, expected: { status: "ok", scoreRange: [80, 60] } });
    expect(m).toContain("expected.scoreRange: scoreRange min must not be above max");
  });

  it("rejects an unknown level and status", () => {
    expect(ClipManifestSchema.safeParse({ ...base, level: "legend" }).success).toBe(false);
    expect(
      ClipManifestSchema.safeParse({ ...base, expected: { status: "bad" } }).success,
    ).toBe(false);
  });

  it("accepts a baseline", () => {
    const r = ClipManifestSchema.safeParse({
      ...base,
      baseline: { runs: [{ status: "ok", score: 70 }], recordedAt: "2026-10-05" },
    });
    expect(r.success).toBe(true);
  });

  it("rejects non-integer or out-of-range scoreRange values", () => {
    expect(messages({ ...base, expected: { status: "ok", scoreRange: [60.5, 80] } }).length).toBeGreaterThan(0);
    expect(messages({ ...base, expected: { status: "ok", scoreRange: [-1, 80] } }).length).toBeGreaterThan(0);
    expect(messages({ ...base, expected: { status: "ok", scoreRange: [60, 101] } }).length).toBeGreaterThan(0);
    expect(ClipManifestSchema.safeParse({ ...base, expected: { status: "ok", scoreRange: [0, 100] } }).success).toBe(true);
  });

  it("requires the consistency case and consistency mode together", () => {
    const a = messages({
      ...base,
      mode: "single",
      case: "consistency",
      expected: { status: "ok", reps: 5 },
    });
    expect(a).toContain("mode: A consistency case needs mode \"consistency\"");
    const b = messages({ ...base, mode: "consistency" });
    expect(b).toContain("case: Mode \"consistency\" needs case \"consistency\"");
  });

  it("ties case to expected status", () => {
    expect(
      messages({ ...base, case: "wrong_technique", expected: { status: "ok" } }),
    ).toContain('expected.status: A wrong_technique clip must expect status "wrongTechnique"');
    expect(
      messages({ ...base, case: "poor_filming", expected: { status: "ok" } }),
    ).toContain('expected.status: A poor_filming clip must expect status "refilm"');
    expect(
      messages({ ...base, expected: { status: "refilm", scoreRange: [60, 80] } }),
    ).toContain('expected.status: A clean clip must expect status "ok"');
    expect(
      ClipManifestSchema.safeParse({ ...base, case: "wrong_technique", expected: { status: "wrongTechnique" } }).success,
    ).toBe(true);
    expect(
      ClipManifestSchema.safeParse({ ...base, case: "poor_filming", expected: { status: "refilm" } }).success,
    ).toBe(true);
  });

  it("requires slowMotion true for a slow_motion case", () => {
    expect(
      messages({ ...base, case: "slow_motion", expected: { status: "ok" } }),
    ).toContain("expected.slowMotion: A slow_motion clip needs expected.slowMotion to be true");
    expect(
      ClipManifestSchema.safeParse({ ...base, case: "slow_motion", expected: { status: "ok", slowMotion: true } }).success,
    ).toBe(true);
  });
});
