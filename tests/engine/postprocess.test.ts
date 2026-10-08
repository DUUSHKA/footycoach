import { describe, it, expect, vi } from "vitest";

vi.mock("@/content", () => ({
  getTechnique: (id: string) =>
    id === "curl" ? { filmingTips: ["a", "b", "c", "d", "e", "f"] } : undefined,
}));

import { applyLevel, gate } from "@/lib/engine/postprocess";
import type { SingleResult } from "@/lib/engine/result";

function make(over: Partial<SingleResult> = {}): SingleResult {
  return {
    wrongTechniqueDetected: false,
    wrongTechniqueReason: "",
    insufficientEvidence: false,
    checklistItemsVisible: 5,
    confidenceScore: 80,
    confidenceReason: "clear view",
    overallScore: 70,
    phaseScores: { approach: 20, strike: 60, followThrough: 40 },
    contactAt: "0:02",
    timingAnalysis: { observation: "", score: 50, tip: "" },
    ballContact: { zone: "", surface: "", quality: "clean", score: 50, feedback: "" },
    summary: "",
    strengths: [],
    proSimilarities: [],
    improvements: [],
    bodyMechanics: { bodyLean: "", hipRotation: "", armPosition: "", headPosition: "" },
    keyDeltas: [],
    replayCues: [],
    whatWouldMake90: "",
    focusDrill: { name: "", description: "", reps: "" },
    personalizedTip: "",
    nextStep: "",
    ...over,
  };
}

describe("applyLevel", () => {
  it("boosts beginner scores and caps at 100", () => {
    expect(applyLevel(make({ overallScore: 70 }), "beginner").overallScore).toBe(85);
    expect(applyLevel(make({ overallScore: 95 }), "beginner").overallScore).toBe(100);
  });
  it("raises phase scores below the floor and leaves others", () => {
    const out = applyLevel(make(), "beginner");
    expect(out.phaseScores).toEqual({ approach: 40, strike: 60, followThrough: 40 });
  });
  it("does not mutate the input", () => {
    const input = make();
    applyLevel(input, "beginner");
    expect(input.overallScore).toBe(70);
    expect(input.phaseScores.approach).toBe(20);
  });
  it("leaves zero-score and wrong-technique results untouched", () => {
    const zero = make({ overallScore: 0 });
    expect(applyLevel(zero, "beginner")).toEqual(zero);
    const wrong = make({ wrongTechniqueDetected: true });
    expect(applyLevel(wrong, "beginner")).toEqual(wrong);
  });
  it("does not boost for levels with zero boost", () => {
    expect(applyLevel(make(), "elite").overallScore).toBe(70);
  });
});

describe("gate", () => {
  it("refilms below 50 with up to 4 tips and the confidence reason", () => {
    const r = make({ confidenceScore: 49, confidenceReason: "too dark" });
    const out = gate(r, "curl");
    expect(out).toEqual({
      status: "refilm",
      reason: "too dark",
      filmingTips: ["a", "b", "c", "d"],
      result: r,
    });
  });
  it("uses empty tips for unknown techniques", () => {
    const out = gate(make({ confidenceScore: 10 }), "nope");
    expect(out.status === "refilm" && out.filmingTips).toEqual([]);
  });
  it("is ok at 50", () => {
    const r = make({ confidenceScore: 50 });
    expect(gate(r, "curl")).toEqual({ status: "ok", result: r });
  });
  it("returns wrongTechnique with full confidence", () => {
    const out = gate(make({ wrongTechniqueDetected: true, wrongTechniqueReason: "that is a pass" }), "curl");
    expect(out).toEqual({ status: "wrongTechnique", detected: "", reason: "that is a pass", confidence: 100 });
  });
});
