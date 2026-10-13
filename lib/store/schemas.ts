import { z } from "zod";
import { LevelSchema } from "@/content/schema";

const base = { id: z.string().min(1), userId: z.literal("local"), schemaVersion: z.literal(1) };

export const AnalysisRecordSchema = z.object({
  ...base,
  mode: z.enum(["single", "consistency", "sequence", "shot"]),
  techniqueId: z.string(),
  level: LevelSchema,
  result: z.unknown(),
  videoId: z.string().optional(),
  legacy: z.literal(true).optional(),
  createdAt: z.string(),
});

export const ProfileSchema = z.object({
  ...base,
  name: z.string(),
  age: z.number().optional(),
  heightCm: z.number().optional(),
  weightKg: z.number().optional(),
  foot: z.enum(["left", "right", "both"]),
  level: LevelSchema,
  position: z.string().optional(),
  units: z.enum(["metric", "imperial"]),
  proGender: z.enum(["all", "female", "male"]),
  levelHistory: z.array(z.object({ level: LevelSchema, at: z.string(), note: z.string() })).optional(),
  levelRecDismissedAt: z.string().optional(),
});

export const DrillCompletionSchema = z.object({ ...base, drillId: z.string(), completedAt: z.string() });
export const BadgeRecordSchema = z.object({ ...base, badgeId: z.string(), earnedAt: z.string() });

export const ExportFileSchema = z.object({
  app: z.literal("footycoach"),
  formatVersion: z.literal(1),
  exportedAt: z.string(),
  profile: ProfileSchema.optional(),
  analyses: z.array(AnalysisRecordSchema),
  drills: z.array(DrillCompletionSchema),
  badges: z.array(BadgeRecordSchema),
});
