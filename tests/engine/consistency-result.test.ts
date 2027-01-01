import { describe, expect, expectTypeOf, it } from "vitest";
import { ConsistencyResultSchema, type StoredConsistencyResult } from "@/lib/engine/consistency/result";
import { toResponseJsonSchema, type AnalysisOutcome, type StoredResult } from "@/lib/engine/result";

const valid = () => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  confidenceScore: 80,
  confidenceReason: "Clear view of every rep",
  repsDetected: 2,
  reps: [
    { repNumber: 1, startTime: "0:02.0", endTime: "0:05.0", score: 70, quality: "decent", keyObservation: "Good plant" },
    { repNumber: 2, startTime: "0:06.0", endTime: "0:09.0", score: 55, quality: "rough", keyObservation: "Late backswing" },
  ],
  consistencyScore: 62,
  consistencyRating: "inconsistent",
  bestRep: 1,
  worstRep: 2,
  whatVaries: ["backswing"],
  whatStaysSolid: ["head position"],
  varianceAnalysis: "Repeatability problem.",
  coachVerdict: "Good ceiling, can't repeat it.",
  focusDrill: { name: "n", description: "d", reps: "3x10" },
  topFix: { phase: "Plant foot", issue: "Lands wide", fix: "Plant level with the ball" },
  nextStep: "next",
});

describe("ConsistencyResultSchema", () => {
  it("parses a full valid result", () => {
    expect(ConsistencyResultSchema.safeParse(valid()).success).toBe(true);
  });

  it("rejects an unknown rep quality", () => {
    const bad = valid();
    bad.reps[0].quality = "great";
    expect(ConsistencyResultSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects out-of-range scores and rep numbers", () => {
    expect(ConsistencyResultSchema.safeParse({ ...valid(), consistencyScore: 101 }).success).toBe(false);
    const bad = valid();
    bad.reps[0].repNumber = 0;
    expect(ConsistencyResultSchema.safeParse(bad).success).toBe(false);
  });

  it("produces a Gemini-safe JSON schema", () => {
    const json = toResponseJsonSchema(ConsistencyResultSchema) as { required: string[] };
    expect(json.required).toEqual(expect.arrayContaining(["reps", "consistencyScore", "topFix"]));
    const text = JSON.stringify(json);
    expect(text).not.toContain("$ref");
    expect(text).not.toMatch(/"additionalProperties":(true|false)/);
  });
});

describe("AnalysisOutcome generic", () => {
  it("accepts a consistency result and defaults to StoredResult", () => {
    expectTypeOf<Extract<AnalysisOutcome<StoredConsistencyResult>, { status: "ok" }>["result"]>().toEqualTypeOf<StoredConsistencyResult>();
    expectTypeOf<Extract<AnalysisOutcome, { status: "ok" }>["result"]>().toEqualTypeOf<StoredResult>();
  });
});
