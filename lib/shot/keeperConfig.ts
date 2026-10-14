// Browser-safe: no server-only imports.
// Keeper-simulation and shot-speed constants. Konrad tunes these; tests pin the formula, not their realism.
import type { Zone } from "./ids";

export type KeeperLevel = {
  id: string;
  label: string;
  reactionMs: number;
  diveReachM: number;
  diveSpeedMps: number;
};

/** Plan "Keeper levels" table (assumed values, weakest to strongest); no real player names. */
export const KEEPER_LEVELS: readonly KeeperLevel[] = [
  { id: "sunday", label: "Sunday league", reactionMs: 600, diveReachM: 1.6, diveSpeedMps: 3.0 },
  { id: "amateur", label: "Amateur", reactionMs: 500, diveReachM: 2.0, diveSpeedMps: 3.6 },
  { id: "semipro", label: "Semi-pro", reactionMs: 430, diveReachM: 2.3, diveSpeedMps: 4.2 },
  { id: "professional", label: "Professional", reactionMs: 380, diveReachM: 2.5, diveSpeedMps: 4.8 },
  { id: "worldclass", label: "World class", reactionMs: 320, diveReachM: 2.7, diveSpeedMps: 5.3 },
  { id: "elite", label: "Elite keeper", reactionMs: 290, diveReachM: 3.0, diveSpeedMps: 5.6 },
];

/** Plan formula step 3: metres from the keeper's start (goal centre, 1.2 m high) to each zone; assumed geometry. */
export const REACH_NEEDED_M: Record<Exclude<Zone, `miss_${string}`>, number> = {
  TL: 3.4,
  TR: 3.4,
  ML: 2.9,
  MR: 2.9,
  BL: 3.1,
  BR: 3.1,
  TC: 1.4,
  MC: 0.3,
  BC: 1.3,
};

/** Plan formula: distance assumed when the user gave none (roughly the penalty-area edge). */
export const DEFAULT_DISTANCE_M = 16.5;
/** Ruling 5b-9: a penalty with no distance given is taken from the spot, 11 m out (Laws of the Game). */
export const PENALTY_DISTANCE_M = 11;
/** Plan formula step 5: reach a keeper has without diving (assumption). */
export const STANDING_REACH_M = 0.8;
/** Plan formula step 4: penalty keepers guess, so reaction time is multiplied by this (assumption). */
export const PENALTY_REACTION_FACTOR = 0.6;
/** Plan formula step 8: logistic softness in seconds of margin (assumption). */
export const LOGISTIC_SCALE_S = 0.08;
/** Plan formula steps 7–8: goal chance floor and ceiling; out-of-reach shots get the ceiling. */
export const MIN_GOAL_CHANCE = 3;
export const MAX_GOAL_CHANCE = 97;
/** Plan formula step 9: lower bounds of the verdict bands (goal, likely_goal, close, likely_save). */
export const VERDICT_BANDS = { goal: 80, likely_goal: 60, close: 40, likely_save: 20 } as const;

/** Plan "Speed": measured flight must fall in this range, in seconds, after slow-motion correction. */
export const MIN_FLIGHT_S = 0.15;
export const MAX_FLIGHT_S = 3;
/** Plan "Speed": power-based estimate, mph = base + power × per-point. */
export const ESTIMATE_BASE_MPH = 25;
export const ESTIMATE_MPH_PER_POWER = 6.5;
/** Plan "Speed": measured speeds above this are capped and flagged. */
export const SPEED_CAP_MPH = 90;
export const SPEED_CAP_FLAG = "Check the contact and arrival times.";
/** Exact unit conversions: 1 m/s = 3600 / 1609.344 mph, and 3.6 km/h. */
export const MPS_TO_MPH = 3600 / 1609.344;
export const MPS_TO_KPH = 3.6;
