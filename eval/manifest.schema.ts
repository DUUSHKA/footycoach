import { z } from "zod";
import { LevelSchema } from "@/content/schema";

export const EvalStatusSchema = z.enum(["ok", "refilm", "wrongTechnique"]);
export type EvalStatus = z.infer<typeof EvalStatusSchema>;

const ScoreRangeSchema = z.tuple([z.number(), z.number()]);

export const ClipManifestSchema = z
  .object({
    name: z.string().min(1),
    techniqueId: z.string().min(1),
    level: LevelSchema,
    mode: z.enum(["single", "consistency"]),
    case: z.enum([
      "clean",
      "fault",
      "wrong_technique",
      "poor_filming",
      "slow_motion",
      "consistency",
    ]),
    expected: z.object({
      status: EvalStatusSchema,
      scoreRange: ScoreRangeSchema.optional(),
      mustMention: z.array(z.string().min(1)).optional(),
      reps: z.number().int().positive().optional(),
      slowMotion: z.boolean().optional(),
    }),
    baseline: z
      .object({
        runs: z.array(
          z.object({ status: EvalStatusSchema, score: z.number().optional() }),
        ),
        recordedAt: z.string().min(1),
      })
      .optional(),
  })
  .superRefine((m, ctx) => {
    const { scoreRange, mustMention, reps } = m.expected;
    if (m.case === "clean" && !scoreRange) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "scoreRange"],
        message: "A clean clip needs an expected scoreRange",
      });
    }
    if (m.case === "fault" && !mustMention?.length) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "mustMention"],
        message: "A fault clip needs at least one mustMention entry",
      });
    }
    if (m.case === "consistency" && reps === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "reps"],
        message: "A consistency clip needs expected.reps",
      });
    }
    if (scoreRange && scoreRange[0] > scoreRange[1]) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "scoreRange"],
        message: "scoreRange min must not be above max",
      });
    }
  });
export type ClipManifest = z.infer<typeof ClipManifestSchema>;
