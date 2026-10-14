import "server-only";
import { z } from "zod";
import type { Measurements } from "@/lib/measure/types";

export const score = z.number().int().min(0).max(100);

export const SingleResultSchema = z.object({
  wrongTechniqueDetected: z.boolean(),
  wrongTechniqueReason: z.string(),
  insufficientEvidence: z.boolean(),
  checklistItemsVisible: z.number().int().min(0),
  confidenceScore: score,
  confidenceReason: z.string(),
  overallScore: score,
  phaseScores: z.record(z.string(), score),
  // "m:ss.s" strings; format deliberately not enforced (model may return junk, UI skips bad ones).
  contactAt: z.string(),
  timingAnalysis: z.object({ observation: z.string(), score, tip: z.string() }),
  ballContact: z.object({
    zone: z.string(),
    surface: z.string(),
    quality: z.enum(["clean", "glancing", "mishit", "excellent"]),
    score,
    feedback: z.string(),
  }),
  summary: z.string(),
  strengths: z.array(z.string()),
  proSimilarities: z.array(z.string()),
  improvements: z.array(
    z.object({
      phase: z.string(),
      issue: z.string(),
      fix: z.string(),
      proComparison: z.string(),
      timestamp: z.string(),
    }),
  ),
  bodyMechanics: z.object({
    bodyLean: z.string(),
    hipRotation: z.string(),
    armPosition: z.string(),
    headPosition: z.string(),
  }),
  keyDeltas: z.array(z.string()),
  spaceAwareness: z
    .object({
      headPosition: z.enum(["up", "down", "mixed"]),
      score,
      observation: z.string(),
      tip: z.string(),
    })
    .optional(),
  replayCues: z.array(
    z.object({ timestamp: z.string(), label: z.string(), observation: z.string(), tip: z.string() }),
  ),
  whatWouldMake90: z.string(),
  focusDrill: z.object({ name: z.string(), description: z.string(), reps: z.string() }),
  personalizedTip: z.string(),
  nextStep: z.string(),
});

export type SingleResult = z.infer<typeof SingleResultSchema>;

/** The model's result plus what the server attaches after post-processing. */
export type StoredResult = SingleResult & {
  proScores?: Record<string, number>;
  matchedProId?: string;
  measurements?: Measurements;
};

export type AnalysisOutcome<R = StoredResult> =
  | { status: "ok"; result: R }
  | { status: "refilm"; reason: string; filmingTips: string[]; result: R }
  | { status: "wrongTechnique"; detected: string; reason: string; confidence: number }
  | { status: "error"; message: string };

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node)
        .filter(([k, v]) => {
          if (k === "$schema" || k === "propertyNames") return false;
          // Boolean additionalProperties is rejected; a schema object (record values) is kept.
          if (k === "additionalProperties" && typeof v === "boolean") return false;
          return true;
        })
        .map(([k, v]) => [k, k === "properties" ? looseTechniqueId(strip(v)) : strip(v)]),
    );
  }
  return node;
}

/**
 * Gemini rejects a technique-id enum of catalogue size (400 INVALID_ARGUMENT, seen live in sequence mode),
 * so the model gets a plain string; the Zod enum still rejects unknown ids on parse.
 */
function looseTechniqueId(props: unknown): unknown {
  if (!props || typeof props !== "object" || !("techniqueId" in props)) return props;
  return { ...props, techniqueId: { type: "string" } };
}

/** JSON Schema for Gemini's responseJsonSchema, minus keywords it rejects. */
export function toResponseJsonSchema(schema: z.ZodType): object {
  return strip(z.toJSONSchema(schema)) as object;
}
