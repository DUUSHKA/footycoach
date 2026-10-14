import "server-only";
import { levelSection, profileSection, slowMoNote } from "@/lib/engine/prompts/sections/context";
import { CONFIDENCE_RUBRIC } from "@/lib/engine/prompts/sections/output";
import type { PromptCtx, PromptSection } from "@/lib/engine/prompts/types";

const roleSection = (ctx: PromptCtx): string =>
  `You are an elite soccer coach assessing a SEQUENCE. Watch this complete video. The player performs several different techniques back to back in one clip.${slowMoNote(ctx)}

Real coaches judge each technique on its own and how well the player links them together.`;

const hintsSection = (ctx: PromptCtx): string | null => {
  const seq = ctx.sequence;
  if (!seq || seq.hints.length === 0) return null;
  const names = new Map(seq.catalogue.map((t) => [t.id, t.name]));
  const lines = seq.hints.map((id, i) => {
    const name = names.get(id);
    return name ? `${i + 1}. ${name} (${id})` : `${i + 1}. ${id}`;
  });
  return `PLAYER HINTS — the player says they performed these techniques, in this order:
${lines.join("\n")}
These hints are a guide only: use them as the main guide, include techniques that are not listed, and never score a listed technique you cannot see.`;
};

const jobSection = (): string => `YOUR JOB:
1. Watch the whole clip from start to finish.
2. Find every technique the player performs, in the order they happen (2–6 techniques work best; one is still valid). Give each its startTime and endTime.
3. Score each technique (0-100) on its own, plus the five phases: approach, execution, followThrough, bodyShape, timing.
4. Score each transition between neighbouring techniques: how cleanly the player moves from one technique into the next. fromSkill and toSkill are 1-based skill numbers in the skills list, and toSkill is always fromSkill + 1.
5. Rate the overall flow of the whole sequence.`;

const catalogueSection = (ctx: PromptCtx): string | null => {
  const seq = ctx.sequence;
  if (!seq || seq.catalogue.length === 0) return null;
  return `TECHNIQUE CATALOGUE — every techniqueId must be one of these ids; if a technique is not listed exactly, use the closest match:
${seq.catalogue.map((t) => `${t.id}: ${t.name} (${t.category})`).join("\n")}`;
};

const bandsSection = (): string => `OVERALL SCORE BANDS (overallScore, the whole sequence including transitions):
- 85+ = every technique clean and linked without hesitation
- 70-84 = solid techniques, minor hesitation between some
- 50-69 = visible errors or broken flow between techniques
- below 50 = most techniques or transitions break down

SEQUENCE RATING (sequenceRating) — the level the whole sequence looks like:
- "beginner" = techniques recognisable but rough, long resets between them
- "developing" = correct shapes with frequent errors or pauses
- "competent" = reliable techniques with mostly smooth transitions
- "advanced" = clean techniques linked at speed
- "elite" = fluent, sharp and game-ready throughout`;

const confidenceSection = (): string =>
  "CONFIDENCE — if you cannot clearly tell where one technique ends and the next begins, or see the key moments of each, report low confidence rather than guessing.";

const requiredSection = (): string => `REQUIRED FIELDS — include ALL of these. Keep every text field concise (1-2 sentences):
- skills: one item per technique, in order, with techniqueId (a catalogue id), startTime and endTime ("m:ss.s", e.g. "0:02.4", to the tenth of a second), score (0-100), quality ("clean", "decent", "rough" or "poor"), keyObservation (one sentence on what defined THIS technique), improvement (the single most useful fix) and phaseScores (approach, execution, followThrough, bodyShape, timing, each 0-100).
- transitions: one item per pair of neighbouring techniques with fromSkill and toSkill (1-based skill numbers, toSkill = fromSkill + 1), quality ("excellent", "smooth", "hesitant" or "poor"), score (0-100) and observation. Empty when only one technique is found.
- overallScore (0-100, using the bands above) and sequenceRating ("beginner", "developing", "competent", "advanced" or "elite").
- flowAnalysis: 2-3 sentences on how the sequence flows as a whole.
- strengths and improvements: short lists for the whole sequence.
- coachSummary: one punchy sentence a coach would say after watching the sequence.
- confidenceScore (0-100; below 50 if techniques or key moments are unclear) and confidenceReason. ${CONFIDENCE_RUBRIC}
Return ONLY a JSON object matching the response schema.`;

export const SEQUENCE_SECTIONS: PromptSection[] = [
  roleSection,
  profileSection,
  levelSection,
  hintsSection,
  jobSection,
  catalogueSection,
  bandsSection,
  confidenceSection,
  requiredSection,
];
