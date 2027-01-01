import { describe, expect, it } from "vitest";
import { scoreOf } from "@/lib/progress/score";
import { isComparableConsistency, toConsistencyView } from "@/lib/results/consistencyView";
import { buildRepMarkers } from "@/lib/results/markers";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistency, consistencyOk, consistencyRefilm, okOutcome } from "./fixtures";

const rec = (result: unknown, over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: "c1",
  userId: "local",
  schemaVersion: 1,
  mode: "consistency",
  techniqueId: "inside_foot_curl",
  level: "intermediate",
  result,
  createdAt: "2026-10-13T10:00:00.000Z",
  ...over,
});

describe("isComparableConsistency", () => {
  const repless = { status: "refilm", reason: "r", filmingTips: [], result: consistency({ reps: [], repsDetected: 0 }) };
  it("is false only for refilm sessions with no reps", () => {
    expect(isComparableConsistency(rec(repless))).toBe(false);
    expect(isComparableConsistency(rec(consistencyOk()))).toBe(true);
    expect(isComparableConsistency(rec(consistencyRefilm()))).toBe(true);
  });
  it("keeps records it cannot read as comparable", () => {
    expect(isComparableConsistency(rec({ status: "ok", result: { sessionScore: 5 } }))).toBe(true);
  });
  it("does not delta against a repless previous", () => {
    expect(toConsistencyView(rec(consistencyOk()), rec(repless))!.delta).toBeUndefined();
  });
});

describe("toConsistencyView", () => {
  it("maps every consistency result field", () => {
    const v = toConsistencyView(rec(consistencyOk()))!;
    expect(v).toEqual({
      status: "ok",
      techniqueId: "inside_foot_curl",
      score: 69,
      consistency: 68,
      rating: "Fairly consistent",
      confidence: 78,
      confidenceReason: "All reps in frame",
      repsDetected: 3,
      reps: [
        { number: 1, startTime: "0:01.0", endTime: "0:02.5", score: 64, quality: "Decent", keyObservation: "Plant foot drifted wide" },
        { number: 2, startTime: "0:03.0", endTime: "0:04.5", score: 81, quality: "Clean", keyObservation: "Locked ankle through contact", tag: "Best" },
        { number: 3, startTime: "0:05.0", endTime: "0:06.5", score: 47, quality: "Rough", keyObservation: "Leaned back on contact", tag: "Weakest" },
      ],
      whatVaries: ["Plant foot distance"],
      whatStaysSolid: ["Head over the ball"],
      varianceAnalysis: "The plant foot moves when you rush.",
      coachVerdict: "Same shape, the plant wanders.",
      drill: { name: "Gate plants", description: "Plant between two cones", reps: "4x8" },
      nextStep: "Slow the run-up.",
      fix: { phase: "Plant Foot", issue: "Your plant foot landed wide on rep 3", fix: "Land it level with the ball" },
      fixAt: "0:05.0",
    });
  });

  it("builds the fix for older sessions from what varies and the next step, without repeating the next step", () => {
    const v = toConsistencyView(rec(consistencyOk({ topFix: undefined })))!;
    expect(v.fix).toEqual({ phase: "", issue: "Plant foot distance", fix: "Slow the run-up." });
    expect(v.nextStep).toBe("");
  });

  it("has no fix when there is nothing to base it on", () => {
    const blank = { phase: "", issue: " ", fix: "" };
    expect(toConsistencyView(rec(consistencyOk({ topFix: blank, whatVaries: [] })))!.fix).toBeUndefined();
    expect(toConsistencyView(rec(consistencyOk({ topFix: undefined, reps: [] })))!.fix).toBeUndefined();
  });

  it("shows the same score as history, progress and compare", () => {
    const r = rec(consistencyOk({ consistencyScore: 40, sessionScore: 83 }));
    expect(toConsistencyView(r)!.score).toBe(scoreOf(r));
  });

  it("sentence-cases every rating and quality", () => {
    expect(toConsistencyView(rec(consistencyOk({ consistencyRating: "very consistent" }))))!.toMatchObject({ rating: "Very consistent" });
    const poor = consistency().reps.map((r) => ({ ...r, quality: "poor" as const }));
    expect(toConsistencyView(rec(consistencyOk({ reps: poor })))!.reps[0].quality).toBe("Poor");
  });

  it("tags no weakest rep when there is only one rep", () => {
    const one = consistency().reps.slice(0, 1);
    const v = toConsistencyView(rec(consistencyOk({ reps: one, bestRep: 1, worstRep: 1 })))!;
    expect(v.reps[0].tag).toBe("Best");
  });

  it("carries the refilm reason and at most four tips", () => {
    const v = toConsistencyView(rec(consistencyRefilm()))!;
    expect(v.status).toBe("refilm");
    expect(v.refilm).toEqual({ reason: "The reps were hard to tell apart.", filmingTips: ["Pause between reps"] });
  });

  it("computes the delta against the previous consistency record only", () => {
    const prev = rec(consistencyOk({ consistencyScore: 60, sessionScore: 90 }), { id: "c0" });
    // By session score (69 - 90), not consistency score (68 - 60).
    expect(toConsistencyView(rec(consistencyOk()), prev)!.delta).toBe(-21);
    const single = rec(okOutcome({ overallScore: 50 }), { id: "s0", mode: "single" });
    expect(toConsistencyView(rec(consistencyOk()), single)!.delta).toBeUndefined();
    expect(toConsistencyView(rec(consistencyOk()))!.delta).toBeUndefined();
  });

  it("returns null for records it cannot read", () => {
    expect(toConsistencyView(rec({ status: "error", message: "x" }))).toBeNull();
    expect(toConsistencyView(rec(okOutcome()))).toBeNull();
    expect(toConsistencyView(rec(consistencyOk(), { mode: "single" }))).toBeNull();
  });
});

describe("buildRepMarkers", () => {
  const reps = toConsistencyView(rec(consistencyOk()))!.reps;

  it("adds one marker per rep, the weakest as a fix", () => {
    expect(buildRepMarkers(reps, 9)).toEqual([
      { id: "rep-1", timeSec: 1, label: "Rep 1", kind: "contact" },
      { id: "rep-2", timeSec: 3, label: "Rep 2", kind: "contact" },
      { id: "rep-3", timeSec: 5, label: "Rep 3", kind: "fix" },
    ]);
  });

  it("skips malformed and past-the-end start times", () => {
    const bad = [{ ...reps[0], startTime: "soon" }, { ...reps[1], startTime: "0:12.0" }, reps[2]];
    expect(buildRepMarkers(bad, 9)).toEqual([{ id: "rep-3", timeSec: 5, label: "Rep 3", kind: "fix" }]);
  });
});
