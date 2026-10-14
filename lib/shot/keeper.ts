// Browser-safe: no server-only imports. Implements the plan's keeper formula exactly.
import type { ShotMode, Zone } from "./ids";
import {
  DEFAULT_DISTANCE_M,
  PENALTY_DISTANCE_M,
  KEEPER_LEVELS,
  LOGISTIC_SCALE_S,
  MAX_GOAL_CHANCE,
  MIN_GOAL_CHANCE,
  PENALTY_REACTION_FACTOR,
  REACH_NEEDED_M,
  STANDING_REACH_M,
  VERDICT_BANDS,
} from "./keeperConfig";

export { KEEPER_LEVELS };

export type Verdict = "goal" | "likely_goal" | "close" | "likely_save" | "save" | "miss";

export type KeeperOutcome = { levelId: string; label: string; goalChance: number; verdict: Verdict };

function verdictFor(chance: number): Verdict {
  if (chance >= VERDICT_BANDS.goal) return "goal";
  if (chance >= VERDICT_BANDS.likely_goal) return "likely_goal";
  if (chance >= VERDICT_BANDS.close) return "close";
  if (chance >= VERDICT_BANDS.likely_save) return "likely_save";
  return "save";
}

export function keeperOutcomes(shot: {
  zone: Zone;
  speedMps: number;
  distanceM: number | null;
  mode: ShotMode;
}): KeeperOutcome[] {
  const reachM = (REACH_NEEDED_M as Partial<Record<Zone, number>>)[shot.zone];
  if (reachM === undefined) {
    return KEEPER_LEVELS.map((l) => ({ levelId: l.id, label: l.label, goalChance: 0, verdict: "miss" }));
  }
  const fallbackM = shot.mode === "penalty" ? PENALTY_DISTANCE_M : DEFAULT_DISTANCE_M;
  const flight = (shot.distanceM ?? fallbackM) / shot.speedMps;
  return KEEPER_LEVELS.map((l) => {
    let goalChance: number;
    if (reachM > l.diveReachM + STANDING_REACH_M) {
      goalChance = MAX_GOAL_CHANCE;
    } else {
      const reactionMs = shot.mode === "penalty" ? l.reactionMs * PENALTY_REACTION_FACTOR : l.reactionMs;
      const needed = reactionMs / 1000 + Math.max(0, reachM - STANDING_REACH_M) / l.diveSpeedMps;
      const margin = flight - needed;
      const raw = Math.round(100 / (1 + Math.exp(margin / LOGISTIC_SCALE_S)));
      goalChance = Math.min(MAX_GOAL_CHANCE, Math.max(MIN_GOAL_CHANCE, raw));
    }
    return { levelId: l.id, label: l.label, goalChance, verdict: verdictFor(goalChance) };
  });
}
