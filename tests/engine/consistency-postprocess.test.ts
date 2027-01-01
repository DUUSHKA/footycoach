import { describe, expect, it } from "vitest";
import type { ConsistencyResult } from "@/lib/engine/consistency/result";
import { consistencyPostProcess, normalizeConsistency } from "@/lib/engine/consistency/postprocess";

const rep = (repNumber: number, score: number) => ({
  repNumber,
  startTime: "0:01.0",
  endTime: "0:03.0",
  score,
  quality: "decent" as const,
  keyObservation: "obs",
});

const result = (over: Partial<ConsistencyResult> = {}): ConsistencyResult => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  confidenceScore: 80,
  confidenceReason: "clear",
  repsDetected: 3,
  reps: [rep(1, 60), rep(2, 70), rep(3, 80)],
  consistencyScore: 62,
  consistencyRating: "inconsistent",
  bestRep: 3,
  worstRep: 1,
  whatVaries: [],
  whatStaysSolid: [],
  varianceAnalysis: "v",
  coachVerdict: "c",
  topFix: { phase: "p", issue: "i", fix: "f" },
  focusDrill: { name: "n", description: "d", reps: "r" },
  nextStep: "next",
  ...over,
});

describe("normalizeConsistency", () => {
  it("fixes repsDetected", () => {
    expect(normalizeConsistency(result({ repsDetected: 9 })).repsDetected).toBe(3);
  });

  it("replaces an out-of-range best and worst with argmax / argmin", () => {
    const n = normalizeConsistency(result({ bestRep: 99, worstRep: 0 }));
    expect(n.bestRep).toBe(3);
    expect(n.worstRep).toBe(1);
  });

  it("breaks ties toward the lower repNumber", () => {
    const reps = [rep(1, 70), rep(2, 70), rep(3, 70)];
    const n = normalizeConsistency(result({ reps, bestRep: 9, worstRep: 9 }));
    expect(n.bestRep).toBe(1);
    expect(n.worstRep).toBe(1);
  });

  it("keeps valid best and worst, and does not mutate", () => {
    const r = result({ repsDetected: 5, bestRep: 2, worstRep: 3 });
    const n = normalizeConsistency(r);
    expect(n.bestRep).toBe(2);
    expect(n.worstRep).toBe(3);
    expect(r.repsDetected).toBe(5);
    expect(n).not.toBe(r);
  });

  it("recomputes worst when best and worst are valid but equal while scores differ", () => {
    const n = normalizeConsistency(result({ bestRep: 2, worstRep: 2 }));
    expect(n.bestRep).toBe(2);
    expect(n.worstRep).toBe(1);
  });

  it("handles zero reps", () => {
    expect(normalizeConsistency(result({ reps: [], repsDetected: 4 })).repsDetected).toBe(0);
  });
});

describe("consistencyPostProcess", () => {
  const ctx = (level: string) => ({ techniqueId: "power_shot", level });

  it("adds the level boost to the session score only", () => {
    const o = consistencyPostProcess(result(), ctx("beginner"));
    expect(o.status).toBe("ok");
    if (o.status !== "ok") return;
    expect(o.result.sessionScore).toBe(85);
    expect(o.result.consistencyScore).toBe(62);
    expect(o.result.reps.map((r) => r.score)).toEqual([60, 70, 80]);
  });

  it("gives no boost at elite and caps at 100", () => {
    const elite = consistencyPostProcess(result(), ctx("elite"));
    if (elite.status !== "ok") throw new Error("expected ok");
    expect(elite.result.sessionScore).toBe(70);
    const high = consistencyPostProcess(result({ reps: [rep(1, 95), rep(2, 98)] }), ctx("beginner"));
    if (high.status !== "ok") throw new Error("expected ok");
    expect(high.result.sessionScore).toBe(100);
  });

  it("normalizes before scoring", () => {
    const o = consistencyPostProcess(result({ bestRep: 50 }), ctx("elite"));
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.bestRep).toBe(3);
  });

  it("returns wrongTechnique", () => {
    const o = consistencyPostProcess(
      result({ wrongTechniqueDetected: true, wrongTechniqueReason: "dribbling" }),
      ctx("elite"),
    );
    expect(o).toEqual({ status: "wrongTechnique", detected: "", reason: "dribbling", confidence: 100 });
  });

  it("refilms below 50 confidence with filming tips", () => {
    const o = consistencyPostProcess(result({ confidenceScore: 49, confidenceReason: "blurry" }), ctx("elite"));
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe("blurry");
    expect(o.filmingTips.length).toBeLessThanOrEqual(4);
    expect(o.result.sessionScore).toBe(70);
  });

  it("does not refilm at exactly 50", () => {
    expect(consistencyPostProcess(result({ confidenceScore: 50 }), ctx("elite")).status).toBe("ok");
  });

  it("refilms with the exact reason when no reps were found", () => {
    const o = consistencyPostProcess(result({ reps: [], repsDetected: 0 }), ctx("elite"));
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe("No complete reps were found. Film at least two reps.");
    expect(o.result.sessionScore).toBe(0);
  });

  it("refilms a single rep with its own reason", () => {
    const o = consistencyPostProcess(result({ reps: [rep(1, 80)], repsDetected: 1, bestRep: 1, worstRep: 1 }), ctx("elite"));
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe("Only one complete rep was found. Film at least two reps.");
    expect(o.result.sessionScore).toBe(80);
  });

  it("keeps precedence: wrongTechnique, then low confidence, then rep count", () => {
    const one = { reps: [rep(1, 80)], repsDetected: 1, bestRep: 1, worstRep: 1 };
    expect(consistencyPostProcess(result({ ...one, wrongTechniqueDetected: true }), ctx("elite")).status).toBe("wrongTechnique");
    const low = consistencyPostProcess(result({ ...one, confidenceScore: 20, confidenceReason: "blurry" }), ctx("elite"));
    expect(low.status === "refilm" && low.reason).toBe("blurry");
  });

  it("accepts exactly two reps", () => {
    const two = { reps: [rep(1, 60), rep(2, 80)], repsDetected: 2, bestRep: 2, worstRep: 1 };
    expect(consistencyPostProcess(result(two), ctx("elite")).status).toBe("ok");
  });
});
