import "server-only";
import { levelConfig } from "@/lib/engine/config/levels";
import { levelLabel, profileSection, slowMoNote } from "@/lib/engine/prompts/sections/context";
import { CONFIDENCE_RUBRIC } from "@/lib/engine/prompts/sections/output";
import type { PromptCtx, PromptSection } from "@/lib/engine/prompts/types";

const roleSection = (ctx: PromptCtx): string =>
  `You are an elite soccer coach assessing CONSISTENCY. Watch this complete video. The player performs the same technique (${ctx.technique.name}) multiple times back-to-back.${slowMoNote(ctx)}

Real coaches judge repeatability, not one-off execution.`;

const previousSection = (ctx: PromptCtx): string | null => {
  const prev = ctx.previous;
  if (!prev) return null;
  const next = prev.nextStep ? `"${prev.nextStep}"` : "N/A";
  return `LAST CONSISTENCY SESSION: The session score was ${prev.score}/100 on ${prev.createdAt}. Coach recommended: ${next}. Total consistency sessions on this technique: ${prev.count}.`;
};

const levelSection = (ctx: PromptCtx): string => `PLAYER LEVEL: ${levelLabel(ctx.level)}
LEVEL EXPECTATION: ${levelConfig(ctx.level).expectation} This sets the bar for every rep. Judge all reps on the same standard and do not inflate scores for a weak rep or deflate them for a strong one.`;

const jobSection = (): string => `YOUR JOB:
1. Detect each individual attempt (rep) with its timestamps.
2. Score each rep independently (0-100) using the same standard for all.
3. Diagnose the VARIANCE: what specifically changes between the good reps and the weak ones? Plant foot placement? Backswing length? Contact point? Timing? Body lean?
4. Verdict: is the player's problem their ceiling (the best rep is weak) or their repeatability (the best rep is good but they cannot reproduce it)?`;

const bandsSection = (): string => `CONSISTENCY SCORE BANDS (consistencyScore, how repeatable the execution is):
- 85+ = nearly identical reps
- 65-84 = same shape, minor variance
- 45-64 = visible variance in key mechanics
- below 45 = every rep is different`;

const confidenceSection = (): string =>
  "CONFIDENCE — if you cannot clearly distinguish individual reps or see the key moments of each, report low confidence rather than guessing.";

const requiredSection = (): string => `REQUIRED FIELDS — include ALL of these. Keep every text field concise (1-2 sentences):
- wrongTechniqueDetected (boolean) and wrongTechniqueReason.
- confidenceScore (0-100; below 50 if reps or key moments are unclear) and confidenceReason. ${CONFIDENCE_RUBRIC}
- repsDetected: the number of attempts found. Score every rep you detect on the same standard and include every complete rep.
- reps: one item per rep with repNumber (1, 2, 3, ...), startTime and endTime ("m:ss.s", e.g. "0:02.4", to the tenth of a second), score (0-100), quality ("clean", "decent", "rough" or "poor") and keyObservation (one sentence on what defined THIS rep).
- consistencyScore (0-100, using the bands above) and consistencyRating ("very consistent", "fairly consistent", "inconsistent" or "erratic").
- bestRep and worstRep: rep numbers.
- whatVaries: specific elements that change between reps. whatStaysSolid: elements that are repeatable across all reps.
- varianceAnalysis: 2-3 sentences with the core diagnosis, ceiling or repeatability, and the single change that would tighten the variance most.
- coachVerdict: one punchy sentence a coach would say after watching all reps.
- focusDrill (name, description, reps) targeting the variance, and nextStep (the most important focus for the next session).
Return ONLY a JSON object matching the response schema.`;

export const CONSISTENCY_SECTIONS: PromptSection[] = [
  roleSection,
  profileSection,
  previousSection,
  levelSection,
  jobSection,
  bandsSection,
  confidenceSection,
  requiredSection,
];
