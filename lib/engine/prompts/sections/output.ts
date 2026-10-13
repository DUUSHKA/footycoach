import "server-only";
import type { PromptCtx } from "../types";

/** Shared confidence calibration text (single and consistency). */
export const CONFIDENCE_RUBRIC =
  'Calibrate honestly: 80-100 = clear view of body AND ball at every key phase including the moment of contact; 60-79 = most phases visible but one key moment obscured, blurry, or out of frame; 40-59 = contact moment OR body positioning not clearly visible, scores are partly inferred; below 40 = analysis is mostly guesswork (ball leaves frame, player too far/small, severe blur, critical angle missing). Do NOT default to high confidence — a low score here is more useful than a wrong analysis. confidenceReason is one sentence naming SPECIFICALLY what you could or couldn\'t see, e.g. "the plant foot was hidden behind the striking leg at contact".';

export const requiredSection = (ctx: PromptCtx): string => {
  const n = ctx.technique.checklist.length;
  const phases = ctx.technique.phases.join(", ");
  const dribble =
    ctx.technique.category === "dribbling"
      ? `\n- spaceAwareness — assess head position throughout: headPosition ("up", "down" or "mixed"), score 0-100, observation, tip.`
      : "";
  return `REQUIRED FIELDS — you MUST include ALL of these in your response, do not skip any. Keep every text field concise (1-2 sentences):
- wrongTechniqueDetected (boolean) and wrongTechniqueReason; insufficientEvidence (boolean); checklistItemsVisible (0-${n}, how many checklist items you could actually see).
- confidenceScore (0-100) and confidenceReason. ${CONFIDENCE_RUBRIC}
- overallScore (0-100) and phaseScores: one 0-100 score for each of: ${phases}. Score 50 if uncertain.
- contactAt — the timestamp ("m:ss.s", e.g. "0:02.4", to the tenth of a second) of the moment of ball contact, or of the peak of the movement if there is no ball.
- timingAnalysis — ALWAYS include, even for static drills: observation (rhythm, tempo, movement timing), score, tip.
- ballContact — ALWAYS include for ANY technique involving a ball: zone (where on the ball), surface (instep, laces, inside, outside, sole), quality ("clean", "glancing", "mishit" or "excellent"), score, feedback. Assess contact zone, foot surface, ankle lock, and quality.${dribble}
- summary (2-3 sentences on what you see in THIS video), strengths, proSimilarities (what already matches the pro reference).
- improvements: each with phase, issue, fix (an exact cue), proComparison (how the pro does it) and timestamp ("m:ss.s" where the issue is visible).
- bodyMechanics: bodyLean, hipRotation, armPosition, headPosition feedback.
- keyDeltas: 3 gaps versus the pro reference.
- replayCues: 2-3 items with timestamp ("m:ss.s"), label, observation, tip.
- whatWouldMake90, focusDrill (name, description, reps), personalizedTip (for this player's position, level and build), nextStep (the most important thing for the next session).
Return ONLY a JSON object matching the response schema.`;
};

export const timestampSection = (ctx: PromptCtx): string => {
  const contact =
    ctx.videoProcessing === "agentic"
      ? "Before scoring, scan the whole clip yourself to locate the exact moment of ball contact, and report it as contactAt"
      : "Report the moment of ball contact as contactAt";
  return `TIMESTAMP CUES — Watch the video timeline and note 2-3 specific moments:
- Reference exact timestamps (e.g. "at 0:02.4") where key technique moments happen
- Tell the player what to look for at each timestamp when rewatching their video
- Focus on: the moment of contact, the peak of follow-through, and any error moments
- ${contact}`;
};

export const ninetySection = (): string =>
  "WHAT WOULD MAKE THIS A 90+ — Describe in 2-3 sentences exactly what elite execution of THIS specific attempt would look like. Be vivid and physical — describe what the player would FEEL and SEE if they performed it perfectly.";
