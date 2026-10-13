import "server-only";
import { levelConfig } from "@/lib/engine/config/levels";
import { refilmTips } from "@/lib/engine/postprocess";
import type { AnalysisOutcome } from "@/lib/engine/result";
import type { ConsistencyResult, StoredConsistencyResult } from "./result";

const REFILM_BELOW = 50;
const NO_REPS_REASON = "No complete reps were found. Film at least two reps.";
const ONE_REP_REASON = "Only one complete rep was found. Film at least two reps.";

type Rep = ConsistencyResult["reps"][number];

/** The rep with the best (or worst) score; ties go to the lower repNumber. */
function pick(reps: Rep[], better: (a: number, b: number) => boolean): number {
  let chosen = reps[0];
  for (const r of reps) {
    if (better(r.score, chosen.score) || (r.score === chosen.score && r.repNumber < chosen.repNumber)) {
      chosen = r;
    }
  }
  return chosen.repNumber;
}

/** Fix model bookkeeping: repsDetected matches reps, best and worst point at real reps. Pure. */
export function normalizeConsistency(r: ConsistencyResult): ConsistencyResult {
  const numbers = new Set(r.reps.map((x) => x.repNumber));
  const empty = r.reps.length === 0;
  const bestRep = empty || numbers.has(r.bestRep) ? r.bestRep : pick(r.reps, (a, b) => a > b);
  const scores = new Set(r.reps.map((x) => x.score));
  // Equal best and worst while scores differ is model bookkeeping noise: recompute worst.
  const worstValid = numbers.has(r.worstRep) && !(r.worstRep === bestRep && scores.size > 1);
  return {
    ...r,
    repsDetected: r.reps.length,
    bestRep,
    worstRep: empty || worstValid ? r.worstRep : pick(r.reps, (a, b) => a < b),
  };
}

function sessionScore(r: ConsistencyResult, level: string): number {
  if (r.reps.length === 0) return 0;
  const mean = r.reps.reduce((sum, x) => sum + x.score, 0) / r.reps.length;
  return Math.min(100, Math.round(mean) + levelConfig(level).boost);
}

/** Decide whether a consistency result is shown, needs a refilm, or is the wrong technique. */
export function consistencyPostProcess(
  raw: ConsistencyResult,
  ctx: { techniqueId: string; level: string },
): AnalysisOutcome<StoredConsistencyResult> {
  const normalized = normalizeConsistency(raw);
  if (normalized.wrongTechniqueDetected) {
    return {
      status: "wrongTechnique",
      detected: "",
      reason: normalized.wrongTechniqueReason,
      confidence: 100,
    };
  }
  const result: StoredConsistencyResult = {
    ...normalized,
    sessionScore: sessionScore(normalized, ctx.level),
  };
  if (normalized.confidenceScore < REFILM_BELOW) {
    return {
      status: "refilm",
      reason: normalized.confidenceReason,
      filmingTips: refilmTips(ctx.techniqueId),
      result,
    };
  }
  if (normalized.reps.length < 2) {
    const reason = normalized.reps.length === 0 ? NO_REPS_REASON : ONE_REP_REASON;
    return { status: "refilm", reason, filmingTips: refilmTips(ctx.techniqueId), result };
  }
  return { status: "ok", result };
}
