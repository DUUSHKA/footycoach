import "server-only";
import type { RunCtx } from "@/lib/engine/modes";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { shotFilmingTips } from "@/lib/shot/tips";
import type { ShotResult, StoredShotResult } from "./result";

const REFILM_BELOW = 50;
export const BALL_NOT_VISIBLE_REASON =
  "The ball couldn't be followed to the goal. Film again with the whole goal in frame.";

/**
 * Decide whether a shot result is shown or needs a refilm. No level boost.
 * mode, distanceM and slowMoFactor are placeholders here; SHOT_MODE.attach sets them from the run,
 * and adds the mode's own filming tip to a refilm.
 */
export const shotPostProcess: (raw: ShotResult, ctx: RunCtx) => AnalysisOutcome<StoredShotResult> = (raw) => {
  const result: StoredShotResult = { ...raw, mode: "openplay", distanceM: null, slowMoFactor: null };
  if (result.confidenceScore < REFILM_BELOW) {
    return { status: "refilm", reason: result.confidenceReason, filmingTips: shotFilmingTips(), result };
  }
  if (!result.ballVisible) {
    return { status: "refilm", reason: BALL_NOT_VISIBLE_REASON, filmingTips: shotFilmingTips(), result };
  }
  return { status: "ok", result };
};
