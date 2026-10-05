import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9-]+$/);
const text = z.string().min(1);

export const CategoryIdSchema = z.enum([
  "shooting",
  "dribbling",
  "passing",
  "first_touch",
  "defending",
  "physical",
  "freestyle",
  "set_pieces",
]);
export type CategoryId = z.infer<typeof CategoryIdSchema>;

export const LevelSchema = z.enum([
  "beginner",
  "intermediate",
  "advanced",
  "semi_pro",
  "professional",
  "elite",
]);
export type Level = z.infer<typeof LevelSchema>;

export const GenderSchema = z.enum(["m", "f"]);
export type Gender = z.infer<typeof GenderSchema>;

export const DifficultySchema = z.enum(["Beginner", "Intermediate", "Advanced", "Expert"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const PlayerSchema = z
  .object({
    id: slug,
    name: text,
    short: text,
    gender: GenderSchema,
  })
  .strict();
export type Player = z.infer<typeof PlayerSchema>;

export const MechanicsSchema = z
  .object({
    bodyLean: text,
    hipRotation: text,
    armPosition: text,
    headPosition: text,
  })
  .strict();
export type Mechanics = z.infer<typeof MechanicsSchema>;

export const ProSchema = z
  .object({
    id: text,
    playerId: slug,
    techniqueId: text,
    emoji: text,
    style: text,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    description: text,
    cues: z.array(text).length(6),
    mechanics: MechanicsSchema,
  })
  .strict();
export type Pro = z.infer<typeof ProSchema>;

// Old data stores a phase as a plain name string.
export const PhaseSchema = z.string().min(1);
export type Phase = z.infer<typeof PhaseSchema>;

export const TechniqueSchema = z
  .object({
    id: text,
    name: text,
    emoji: text,
    alias: z.string().optional(),
    category: CategoryIdSchema,
    difficulty: DifficultySchema,
    phases: z.array(PhaseSchema).min(1),
    checklist: z.array(text).min(1),
    filmingTips: z.array(text).min(1),
  })
  .strict();
export type Technique = z.infer<typeof TechniqueSchema>;

export const DrillSchema = z
  .object({
    id: slug,
    legacyKey: z.string().regex(/^[a-z_]+:\d+$/),
    name: text,
    sets: z.string(),
    reps: z.string(),
    cones: z.string(),
    desc: z.string(),
    difficulty: DifficultySchema,
    techniqueIds: z.array(text).min(1),
  })
  .strict();
export type Drill = z.infer<typeof DrillSchema>;
