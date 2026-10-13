import "server-only";
import { getTechnique } from "@/content";
import { levelConfig } from "@/lib/engine/config/levels";
import type { AnalysisOutcome, SingleResult } from "@/lib/engine/result";

const REFILM_BELOW = 50;
const MAX_TIPS = 4;

/** Post-hoc level calibration: boost the overall score, floor the phase scores. Pure. */
export function applyLevel(result: SingleResult, level: string): SingleResult {
  if (result.overallScore === 0 || result.wrongTechniqueDetected) return { ...result };
  const { boost, phaseFloor } = levelConfig(level);
  return {
    ...result,
    overallScore: Math.min(100, result.overallScore + boost),
    phaseScores: Object.fromEntries(
      Object.entries(result.phaseScores).map(([k, v]) => [k, Math.max(v, phaseFloor)]),
    ),
  };
}

/** Filming tips shown with a refilm outcome. */
export function refilmTips(techniqueId: string): string[] {
  return (getTechnique(techniqueId)?.filmingTips ?? []).slice(0, MAX_TIPS);
}

/** Decide whether a result is shown, needs a refilm, or is the wrong technique. */
export function gate(result: SingleResult, techniqueId: string): AnalysisOutcome {
  if (result.wrongTechniqueDetected) {
    return {
      status: "wrongTechnique",
      detected: "",
      reason: result.wrongTechniqueReason,
      confidence: 100,
    };
  }
  if (result.confidenceScore < REFILM_BELOW) {
    return {
      status: "refilm",
      reason: result.confidenceReason,
      filmingTips: refilmTips(techniqueId),
      result,
    };
  }
  return { status: "ok", result };
}
