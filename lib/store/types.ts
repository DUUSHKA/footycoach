import type { Level } from "@/content/schema";

export type Mode = "single" | "consistency" | "sequence" | "shot";

export interface BaseRecord {
  id: string;
  userId: "local";
  schemaVersion: 1;
}

export interface AnalysisRecord extends BaseRecord {
  mode: Mode;
  techniqueId: string;
  level: Level;
  result: unknown;
  videoId?: string;
  legacy?: true;
  createdAt: string;
}

export interface VideoRecord extends BaseRecord {
  blob: Blob;
  bytes: number;
  durationSec: number;
  pinned: boolean;
  createdAt: string;
}

export interface Profile extends BaseRecord {
  name: string;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  foot: "left" | "right" | "both";
  level: Level;
  position?: string;
  units: "metric" | "imperial";
  proGender: "all" | "female" | "male";
}

export interface DrillCompletion extends BaseRecord {
  drillId: string;
  completedAt: string;
}

export interface BadgeRecord extends BaseRecord {
  badgeId: string;
  earnedAt: string;
}

export interface CrashEntry extends BaseRecord {
  at: string;
  context: string;
  message: string;
}
