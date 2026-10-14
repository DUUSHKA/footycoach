import { z } from "zod";
import { LevelSchema } from "@/content/schema";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { MISSES, SHOT_ID, SHOT_MODES, ZONES } from "@/lib/shot/ids";

export const EvalStatusSchema = z.enum(["ok", "refilm", "wrongTechnique"]);
export type EvalStatus = z.infer<typeof EvalStatusSchema>;

const ScoreSchema = z.number().int().min(0).max(100);
const ScoreRangeSchema = z.tuple([ScoreSchema, ScoreSchema]);

const STATUS_BY_CASE = {
  clean: "ok",
  fault: "ok",
  slow_motion: "ok",
  consistency: "ok",
  sequence: "ok",
  shot: "ok",
  wrong_technique: "wrongTechnique",
  poor_filming: "refilm",
} as const;

export const ClipManifestSchema = z
  .object({
    name: z.string().min(1),
    techniqueId: z.string().min(1),
    level: LevelSchema,
    mode: z.enum(["single", "consistency", "sequence", "shot"]),
    case: z.enum([
      "clean",
      "fault",
      "wrong_technique",
      "poor_filming",
      "slow_motion",
      "consistency",
      "sequence",
      "shot",
    ]),
    expected: z.object({
      status: EvalStatusSchema,
      scoreRange: ScoreRangeSchema.optional(),
      mustMention: z.array(z.string().min(1)).optional(),
      reps: z.number().int().positive().optional(),
      /** Sequence clips: ordered catalogue technique ids that must appear, in this order. */
      techniques: z.array(z.string().min(1)).optional(),
      slowMotion: z.boolean().optional(),
      /** Seconds into the clip where ball contact happens (clear-contact clips only). */
      contactAt: z.number().min(0).optional(),
      /** Shot clips: the expected zone (or miss), checked when given. */
      zone: z.enum([...ZONES, ...MISSES]).optional(),
      /** Shot clips: hand-marked clip times in seconds of contact and of the ball reaching the goal line. */
      contactTime: z.number().min(0).optional(),
      arrivalTime: z.number().min(0).optional(),
      /** Shot clips: how far (s) the model's times may be from the hand-marked ones. */
      toleranceSec: z.number().positive().default(0.1),
    }),
    /** Shot clips: the player's shot mode and, optionally, the distance in metres (the route's range, 2.7–46). */
    shot: z.object({ mode: z.enum(SHOT_MODES), distanceM: z.number().min(2.7).max(46).optional() }).optional(),
    /** Clip length in seconds; feeds the fps choice. Without it the eval passes null. */
    durationSec: z.number().positive().optional(),
    /** Sequence clips: the player's ordered technique ids, sent as hints. */
    hints: z.array(z.string().min(1)).optional(),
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
    if (m.case === "sequence" && m.mode !== "sequence") {
      ctx.addIssue({
        code: "custom",
        path: ["mode"],
        message: 'A sequence case needs mode "sequence"',
      });
    }
    if (m.mode === "sequence" && m.case !== "sequence") {
      ctx.addIssue({
        code: "custom",
        path: ["case"],
        message: 'Mode "sequence" needs case "sequence"',
      });
    }
    if (m.mode === "sequence" && m.techniqueId !== SEQUENCE_ID) {
      ctx.addIssue({
        code: "custom",
        path: ["techniqueId"],
        message: `A sequence clip needs techniqueId "${SEQUENCE_ID}"`,
      });
    }
    if (m.case === "sequence" && !m.expected.techniques?.length) {
      ctx.addIssue({
        code: "custom",
        path: ["expected", "techniques"],
        message: "A sequence clip needs expected.techniques",
      });
    }
    if (m.case === "shot" && m.mode !== "shot") {
      ctx.addIssue({ code: "custom", path: ["mode"], message: 'A shot case needs mode "shot"' });
    }
    if (m.mode === "shot") {
      if (m.case !== "shot" && m.case !== "poor_filming") {
        ctx.addIssue({ code: "custom", path: ["case"], message: 'Mode "shot" needs case "shot" or "poor_filming"' });
      }
      if (m.techniqueId !== SHOT_ID) {
        ctx.addIssue({ code: "custom", path: ["techniqueId"], message: `A shot clip needs techniqueId "${SHOT_ID}"` });
      }
      if (!m.shot) {
        ctx.addIssue({ code: "custom", path: ["shot"], message: "A shot clip needs shot: { mode, distanceM? }" });
      }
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
