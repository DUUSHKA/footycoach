import type { Drill, Player, Pro, Technique } from "../../content/schema";

export interface OldPro {
  id: string;
  name: string;
  short: string;
  img: string;
  style: string;
  color: string;
  description: string;
  cues: string[];
  mechanics: { bodyLean: string; hipRotation: string; armPosition: string; headPosition: string };
}

export interface OldSkill {
  id: string;
  name: string;
  emoji: string;
  aka: string;
  difficulty: string;
}

export interface OldDrill {
  name: string;
  sets: string;
  reps: string;
  cones: string;
  desc: string;
  difficulty: string;
  skillIds: string[];
}

export interface OldContent {
  categoryMeta: Record<string, { skills: OldSkill[] }>;
  phases: Record<string, string[]>;
  checklist: Record<string, string[]>;
  filmingTips: Record<string, string[]>;
  pros: Record<string, OldPro[]>;
  drills: Record<string, OldDrill[]>;
}

export interface MigrationResult {
  players: Player[];
  pros: Pro[];
  techniques: Technique[];
  drills: Drill[];
  /** Schema violations or dangling references found in the old data. Empty when clean. */
  problems: string[];
  /** Report info for the CLI. */
  info: { mergedPlayers: string[]; disambiguatedShorts: string[] };
}
