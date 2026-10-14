import "server-only";
import { z } from "zod";
import { contentBundle } from "@/content/bundle";
import type { Technique } from "@/content/schema";
import { score } from "@/lib/engine/result";
import { SEQUENCE_ID, SEQUENCE_PHASES, SEQUENCE_PHASE_LABELS } from "@/lib/sequence/ids";

const phaseScores = z.object({
  approach: score,
  execution: score,
  followThrough: score,
  bodyShape: score,
  timing: score,
});

/** Schema with the technique id restricted to the given catalogue ids. */
export function sequenceResultSchema(ids: readonly [string, ...string[]]) {
  return z.object({
    // Min 0 so a clip with no recognisable technique parses and post-processing can ask for a refilm.
    skills: z
      .array(
        z.object({
          techniqueId: z.enum(ids),
          // "m:ss.s" strings; format deliberately not enforced (UI skips bad ones).
          startTime: z.string(),
          endTime: z.string(),
          score,
          quality: z.enum(["clean", "decent", "rough", "poor"]),
          keyObservation: z.string(),
          improvement: z.string(),
          phaseScores,
        }),
      )
      .min(0)
      .max(10),
    transitions: z.array(
      z.object({
        fromSkill: z.number().int().min(1),
        toSkill: z.number().int().min(1),
        quality: z.enum(["excellent", "smooth", "hesitant", "poor"]),
        score,
        observation: z.string(),
      }),
    ),
    overallScore: score,
    sequenceRating: z.enum(["beginner", "developing", "competent", "advanced", "elite"]),
    flowAnalysis: z.string(),
    strengths: z.array(z.string()),
    improvements: z.array(z.string()),
    coachSummary: z.string(),
    confidenceScore: score,
    confidenceReason: z.string(),
  });
}

const catalogueIds = contentBundle.techniques.map((t) => t.id) as [string, ...string[]];

export const SequenceResultSchema = sequenceResultSchema(catalogueIds);

export type SequenceResult = z.infer<typeof SequenceResultSchema>;
export type StoredSequenceResult = SequenceResult;

/**
 * Placeholder for prompt context only; never stored or shown.
 * Category "freestyle" is arbitrary: it just has to satisfy the Technique type.
 */
export const SEQUENCE_TECHNIQUE: Technique = {
  id: SEQUENCE_ID,
  name: "Several techniques back to back",
  emoji: "🔗",
  category: "freestyle",
  difficulty: "Intermediate",
  phases: SEQUENCE_PHASES.map((p) => SEQUENCE_PHASE_LABELS[p]),
  checklist: ["Each technique is performed in turn", "Transitions between techniques are controlled"],
  filmingTips: ["Keep the whole body in frame for the full sequence"],
};
