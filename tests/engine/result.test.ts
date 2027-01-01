import { describe, expect, it } from "vitest";
import {
  SingleResultSchema,
  toResponseJsonSchema,
  type AnalysisOutcome,
} from "@/lib/engine/result";

const valid = () => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  insufficientEvidence: false,
  checklistItemsVisible: 5,
  confidenceScore: 80,
  confidenceReason: "Clear side-on view",
  overallScore: 72,
  phaseScores: { "Run-Up": 70, "Plant Foot": 65 },
  contactAt: "0:02",
  timingAnalysis: { observation: "ok", score: 70, tip: "wait" },
  ballContact: { zone: "centre", surface: "laces", quality: "clean", score: 75, feedback: "good" },
  summary: "Solid.",
  strengths: ["balance"],
  proSimilarities: ["head still"],
  improvements: [{ phase: "Plant Foot", issue: "too far", fix: "closer", proComparison: "Pro plants close", timestamp: "0:01" }],
  bodyMechanics: { bodyLean: "a", hipRotation: "b", armPosition: "c", headPosition: "d" },
  keyDeltas: ["a", "b", "c"],
  replayCues: [{ timestamp: "0:01", label: "plant", observation: "o", tip: "t" }],
  whatWouldMake90: "More hip drive.",
  focusDrill: { name: "n", description: "d", reps: "3x10" },
  personalizedTip: "tip",
  nextStep: "next",
});

function hasBoolAdditional(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(hasBoolAdditional);
  if (node && typeof node === "object") {
    return Object.entries(node).some(
      ([k, v]) => (k === "additionalProperties" && typeof v === "boolean") || hasBoolAdditional(v),
    );
  }
  return false;
}

function hasKey(node: unknown, key: string): boolean {
  if (Array.isArray(node)) return node.some((n) => hasKey(n, key));
  if (node && typeof node === "object") {
    return Object.entries(node).some(([k, v]) => k === key || hasKey(v, key));
  }
  return false;
}

describe("SingleResultSchema", () => {
  it("parses a full valid result", () => {
    expect(SingleResultSchema.safeParse(valid()).success).toBe(true);
  });

  it("accepts spaceAwareness when present", () => {
    const r = { ...valid(), spaceAwareness: { headPosition: "up", score: 60, observation: "o", tip: "t" } };
    expect(SingleResultSchema.safeParse(r).success).toBe(true);
  });

  it("fails without contactAt", () => {
    const { contactAt: _c, ...rest } = valid();
    expect(SingleResultSchema.safeParse(rest).success).toBe(false);
  });

  it("fails when overallScore is 101", () => {
    expect(SingleResultSchema.safeParse({ ...valid(), overallScore: 101 }).success).toBe(false);
  });

  it("compiles as an outcome type", () => {
    const o: AnalysisOutcome = { status: "error", message: "x" };
    expect(o.status).toBe("error");
  });
});

describe("toResponseJsonSchema", () => {
  const js = toResponseJsonSchema(SingleResultSchema) as {
    required: string[];
    properties: { phaseScores: { additionalProperties: { type: string; minimum: number; maximum: number } } };
  };

  it("strips $schema, propertyNames and boolean additionalProperties at every depth", () => {
    expect(hasKey(js, "$schema")).toBe(false);
    expect(hasKey(js, "propertyNames")).toBe(false);
    expect(hasBoolAdditional(js)).toBe(false);
  });

  it("has no $ref or definitions", () => {
    expect(hasKey(js, "$ref")).toBe(false);
    expect(hasKey(js, "definitions")).toBe(false);
    expect(hasKey(js, "$defs")).toBe(false);
  });

  it("keeps the phaseScores value schema", () => {
    const ps = js.properties.phaseScores;
    expect(ps.additionalProperties.type).toBe("integer");
    expect(ps.additionalProperties.minimum).toBe(0);
    expect(ps.additionalProperties.maximum).toBe(100);
  });

  it("lists overallScore as required", () => {
    expect(js.required).toContain("overallScore");
  });
});
