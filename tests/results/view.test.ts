import { describe, expect, it } from "vitest";
import { toView } from "@/lib/results/view";
import type { AnalysisRecord } from "@/lib/store/types";
import { measurements, okOutcome, refilmOutcome } from "./fixtures";

const rec = (result: unknown, over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: "a1",
  userId: "local",
  schemaVersion: 1,
  mode: "single",
  techniqueId: "inside_foot_curl",
  level: "intermediate",
  result,
  createdAt: "2026-10-08T10:00:00.000Z",
  ...over,
});

const legacy = (score: number, extra: object = {}) =>
  rec({ score, date: "Mar 10", ...extra }, { legacy: true, id: `legacy:${score}` });

describe("toView", () => {
  it("normalises an ok outcome", () => {
    const v = toView(rec(okOutcome({}, { matchedProId: "messi_curl", measurements: measurements() })))!;
    expect(v.status).toBe("ok");
    expect(v.score).toBe(72);
    expect(v.levelLabel).toBe("Intermediate");
    expect(v.confidence).toBe(80);
    expect(v.delta).toBeUndefined();
    expect(v.phases).toEqual([
      { name: "Run-up", score: 70 },
      { name: "Plant foot", score: 65 },
    ]);
    expect(v.fixes[0].issue).toBe("Plant foot too far");
    expect(v.strengths).toEqual(["Good balance"]);
    expect(v.proSimilarities).toEqual(["Head still like the pro"]);
    expect(v.matchedProId).toBe("messi_curl");
    expect(v.contactAt).toBe("0:02");
    expect(v.drill).toEqual({ name: "Wall curls", description: "Curl against a wall", reps: "3x10" });
    expect(v.whatWouldMake90).toBe("More hip drive.");
    expect(v.nextStep).toBe("Film from the side.");
    expect(v.personalizedTip).toBe("Relax your ankle.");
    expect(v.refilm).toBeUndefined();
    expect(v.detail).toEqual({
      summary: "Solid.",
      confidenceReason: "Clear side-on view",
      insufficientEvidence: false,
      checklistItemsVisible: 5,
      timing: { observation: "ok", score: 70, tip: "wait" },
      ballContact: { zone: "centre", surface: "laces", quality: "clean", score: 75, feedback: "good" },
      bodyMechanics: { bodyLean: "a", hipRotation: "b", armPosition: "c", headPosition: "d" },
      keyDeltas: ["a"],
      replayCues: [{ timestamp: "0:05", label: "Plant moment", observation: "Plant lands late", tip: "Plant earlier" }],
    });
  });

  it("carries space awareness when present", () => {
    const sa = { headPosition: "up" as const, score: 60, observation: "o", tip: "t" };
    expect(toView(rec(okOutcome({ spaceAwareness: sa })))!.detail!.spaceAwareness).toEqual(sa);
  });

  it("formats measurements with units and skips missing values", () => {
    const v = toView(rec(okOutcome({}, { measurements: measurements() })))!;
    expect(v.measurements).toEqual([
      { label: "Torso lean at setup", value: "5°" },
      { label: "Torso lean at action", value: "12°" },
      { label: "Torso lean at follow-through", value: "20°" },
      { label: "Left knee at action", value: "140°" },
      { label: "Torso twist at action", value: "30°" },
      { label: "Arm spread at action", value: "1.3 × shoulder width" },
      { label: "Head tilt at action", value: "10°" },
      { label: "Tracking", value: "40 of 50 frames" },
    ]);
    expect(toView(rec(okOutcome()))!.measurements).toBeUndefined();
  });

  it("computes the delta against a previous new or legacy record", () => {
    const prevNew = rec(okOutcome({ overallScore: 66 }), { id: "a0" });
    expect(toView(rec(okOutcome()), prevNew)!.delta).toBe(6);
    expect(toView(rec(okOutcome()), legacy(80))!.delta).toBe(-8);
    expect(toView(legacy(70), legacy(60))!.delta).toBe(10);
  });

  it("normalises a refilm outcome with its reason and up to 4 tips", () => {
    const v = toView(rec(refilmOutcome()))!;
    expect(v.status).toBe("refilm");
    expect(v.refilm).toEqual({
      reason: "The ball was out of frame.",
      filmingTips: ["Film from the side", "Keep the ball in frame", "Use good light", "Hold the phone still"],
    });
    expect(v.confidence).toBe(40);
    expect(v.matchedProId).toBeUndefined();
  });

  it("reads legacy records as score, phases and strengths only", () => {
    const v = toView(legacy(64, { phaseScores: { Strike: 60 }, strengths: ["Calm"], nextStep: "x" }))!;
    expect(v).toMatchObject({ status: "legacy", score: 64, phases: [{ name: "Strike", score: 60 }], strengths: ["Calm"] });
    expect(v.fixes).toEqual([]);
    expect(v.confidence).toBeUndefined();
    expect(v.nextStep).toBeUndefined();
    expect(v.detail).toBeUndefined();
    expect(toView(legacy(64))!.phases).toEqual([]);
  });

  it("returns null for results it cannot read", () => {
    expect(toView(rec({ status: "error", message: "x" }))).toBeNull();
    expect(toView(rec(null))).toBeNull();
    expect(toView(rec({ date: "Mar 10" }, { legacy: true }))).toBeNull();
  });

  it("ignores an unreadable previous record", () => {
    expect(toView(rec(okOutcome()), rec(null))!.delta).toBeUndefined();
  });
});
