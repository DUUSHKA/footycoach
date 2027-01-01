import "server-only";
import { z } from "zod";
import { score } from "@/lib/engine/result";

export const ConsistencyResultSchema = z.object({
  wrongTechniqueDetected: z.boolean(),
  wrongTechniqueReason: z.string(),
  confidenceScore: score,
  confidenceReason: z.string(),
  repsDetected: z.number().int().min(0),
  reps: z.array(
    z.object({
      repNumber: z.number().int().min(1),
      // "m:ss.s" strings; format deliberately not enforced (model may return junk, UI skips bad ones).
      startTime: z.string(),
      endTime: z.string(),
      score,
      quality: z.enum(["clean", "decent", "rough", "poor"]),
      keyObservation: z.string(),
    }),
  ),
  consistencyScore: score,
  consistencyRating: z.enum(["very consistent", "fairly consistent", "inconsistent", "erratic"]),
  bestRep: z.number().int(),
  worstRep: z.number().int(),
  whatVaries: z.array(z.string()),
  whatStaysSolid: z.array(z.string()),
  varianceAnalysis: z.string(),
  coachVerdict: z.string(),
  topFix: z.object({ phase: z.string(), issue: z.string(), fix: z.string() }),
  focusDrill: z.object({ name: z.string(), description: z.string(), reps: z.string() }),
  nextStep: z.string(),
});

export type ConsistencyResult = z.infer<typeof ConsistencyResultSchema>;

/** The model's result plus the session score the server attaches. Sessions saved before topFix existed lack it. */
export type StoredConsistencyResult = Omit<ConsistencyResult, "topFix"> & {
  topFix?: ConsistencyResult["topFix"];
  sessionScore: number;
};
