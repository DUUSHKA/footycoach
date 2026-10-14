import "server-only";
import type { RunCtx } from "@/lib/engine/modes";
import type { AnalysisOutcome } from "@/lib/engine/result";
import type { SequenceResult, StoredSequenceResult } from "./result";

const REFILM_BELOW = 50;
const NO_SKILLS_REASON = "No techniques were found. Film 2–6 techniques back to back.";

export const SEQUENCE_FILMING_TIPS: string[] = [
  "Film side-on at waist height, 3–5 m away.",
  "Keep your whole body and the ball in frame the whole time.",
  "Do 2–6 techniques back to back, with a short pause between them.",
  "Film in good light.",
];

/** Keep only transitions between neighbouring skills that exist; the first one wins per fromSkill. Pure. */
export function normalizeSequence(r: SequenceResult): SequenceResult {
  const seen = new Set<number>();
  const transitions = r.transitions.filter((t) => {
    const valid = t.fromSkill >= 1 && t.toSkill === t.fromSkill + 1 && t.toSkill <= r.skills.length;
    if (!valid || seen.has(t.fromSkill)) return false;
    seen.add(t.fromSkill);
    return true;
  });
  return { ...r, transitions };
}

/** Decide whether a sequence result is shown or needs a refilm. No level boost: the level only sets prompt expectations. */
export const sequencePostProcess: (raw: SequenceResult, ctx: RunCtx) => AnalysisOutcome<StoredSequenceResult> = (
  raw,
) => {
  const result = normalizeSequence(raw);
  if (result.confidenceScore < REFILM_BELOW) {
    return { status: "refilm", reason: result.confidenceReason, filmingTips: [...SEQUENCE_FILMING_TIPS], result };
  }
  if (result.skills.length === 0) {
    return { status: "refilm", reason: NO_SKILLS_REASON, filmingTips: [...SEQUENCE_FILMING_TIPS], result };
  }
  return { status: "ok", result };
};
