import { z } from "zod";
import { LevelSchema } from "@/content/schema";

export const EvalStatusSchema = z.enum(["ok", "refilm", "wrongTechnique"]);
export type EvalStatus = z.infer<typeof EvalStatusSchema>;

const ScoreSchema = z.number().int().min(0).max(100);
const ScoreRangeSchema = z.tuple([ScoreSchema, ScoreSchema]);

const STATUS_BY_CASE = {
  clean: "ok",
  fault: "ok",
  slow_motion: "ok",
  consistency: "ok",
  wrong_technique: "wrongTechnique",
  poor_filming: "refilm",
} as const;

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
      /** Seconds into the clip where ball contact happens (clear-contact clips only). */
      contactAt: z.number().min(0).optional(),
    }),
    /** Clip length in seconds; feeds the fps choice. Without it the eval passes null. */
    durationSec: z.number().positive().optional(),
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
    if (m.case === "consistency" && m.mode !== "consistency") {
      ctx.addIssue({
        code: "custom",
        path: ["mode"],
        message: 'A consistency case needs mode "consistency"',
      });
    }
    if (m.mode === "consistency" && m.case !== "consistency") {
      ctx.addIssue({
        code: "custom",
        path: ["case"],
        message: 'Mode "consistency" needs case "consistency"',
      });
    }
    const wanted = STATUS_BY_CASE[m.case];
    if (m.expected.status !== wanted) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "status"],
        message: `A ${m.case} clip must expect status "${wanted}"`,
      });
    }
    if (m.case === "slow_motion" && m.expected.slowMotion !== true) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "slowMotion"],
        message: "A slow_motion clip needs expected.slowMotion to be true",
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
