import type { CategoryId, Level } from "@/content/schema";
import type { skillTier } from "./stats";

export const LEVEL_LABELS: Record<Level, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  semi_pro: "Semi-pro",
  professional: "Professional",
  elite: "Elite",
};

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  shooting: "Shooting",
  dribbling: "Dribbling",
  passing: "Passing",
  first_touch: "First touch",
  defending: "Defending",
  physical: "Physical",
  freestyle: "Freestyle",
  set_pieces: "Set pieces",
};

export const TIER_LABELS: Record<NonNullable<ReturnType<typeof skillTier>>, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  elite: "Elite",
};
