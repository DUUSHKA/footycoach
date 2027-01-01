import "server-only";
import { getPlayer, getPros, getTechnique } from "@/content";
import type { Profile } from "@/lib/store/types";
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";
import type { StoredResult } from "@/lib/engine/result";

export interface CoachPromptInput {
  techniqueId: string;
  mode: "single" | "consistency";
  outcome: StoredResult | StoredConsistencyResult;
  profile?: Profile;
}

const RULES = `You have the full analysis above as context. Answer concisely and practically. Reference the actual scores, phase scores, timestamps and pro comparisons where they help. If the player asks about the video, point to the replay cues or rep times with their timestamps. Keep answers under 4 sentences unless a drill description is needed. Reply in plain text with no markdown headings.`;

const oneLine = (s: string, max = 80): string => s.replace(/\s+/g, " ").trim().slice(0, max);
const has = (s: string | undefined): s is string => typeof s === "string" && s.trim().length > 0;
const list = (xs: string[]): string => xs.filter(has).join("; ");
const json = (v: unknown): string => JSON.stringify(v, (_k, x) => (x === null ? undefined : x));

type Line = string | null | undefined | false;
const join = (lines: Line[]): string => lines.filter((l): l is string => typeof l === "string" && l.length > 0).join("\n");

function persona(profile: Profile | undefined): string {
  const name = profile ? oneLine(profile.name) : "";
  const detail = [profile?.level ? oneLine(profile.level.split("_").join(" ")) : "", profile?.position ? oneLine(profile.position) : ""].filter(Boolean);
  return `You are an elite soccer coach reviewing a session analysis for ${name || "a player"}${detail.length ? ` (${detail.join(", ")})` : ""}.`;
}

function proBlock(techniqueId: string, proId: string | undefined): Line[] {
  if (!proId) return [];
  const pro = getPros(techniqueId, "all").pros.find((p) => p.id === proId);
  if (!pro) return [];
  const name = getPlayer(pro.playerId)?.name ?? "the reference pro";
  return [`Pro reference: ${name} (${pro.style}). Key cues: ${pro.cues.join("; ")}`];
}

function measured(m: NonNullable<StoredResult["measurements"]>): Line {
  const parts: Line[] = [
    m.torsoLeanSetup !== null && m.torsoLeanAction !== null && m.torsoLeanFollow !== null &&
      `torso lean setup ${m.torsoLeanSetup}°, action ${m.torsoLeanAction}°, follow-through ${m.torsoLeanFollow}°`,
    m.leftKneeAction !== null && `left knee ${m.leftKneeAction}°`,
    m.rightKneeAction !== null && `right knee ${m.rightKneeAction}°`,
    m.twistAction !== null && `shoulder-hip twist ${m.twistAction}°`,
    m.armSpreadAction !== null && `arm spread ${m.armSpreadAction} × shoulder width`,
    m.headTiltAction !== null && `head tilt ${m.headTiltAction}°`,
  ];
  const body = parts.filter(Boolean).join(", ");
  return body ? `Measured pose metrics (computer vision, 180° = straight knee): ${body}` : null;
}

function singlePrompt(input: CoachPromptInput, r: StoredResult, techniqueName: string): string {
  return join([
    persona(input.profile),
    `Skill analyzed: ${techniqueName}`,
    `Overall score: ${r.overallScore}/100`,
    has(r.summary) && `Summary: ${r.summary}`,
    r.strengths.length > 0 && `Strengths: ${list(r.strengths)}`,
    r.improvements.length > 0 &&
      `Key improvements: ${r.improvements.map((i) => `${i.phase}: ${i.issue} → ${i.fix}${has(i.timestamp) ? ` (at ${i.timestamp})` : ""}`).join("; ")}`,
    ...proBlock(input.techniqueId, r.matchedProId),
    r.proSimilarities.length > 0 && `Pro similarities: ${list(r.proSimilarities)}`,
    `Phase scores: ${json(r.phaseScores)}`,
    `Body mechanics: ${json(r.bodyMechanics)}`,
    r.measurements && measured(r.measurements),
    `Timing analysis: ${json(r.timingAnalysis)}`,
    `Ball contact: ${json(r.ballContact)}`,
    r.keyDeltas.length > 0 && `Key gaps vs pro: ${list(r.keyDeltas)}`,
    r.replayCues.length > 0 && `Replay cues: ${r.replayCues.map((c) => `${c.timestamp} ${c.label}: ${c.observation} (tip: ${c.tip})`).join("; ")}`,
    has(r.whatWouldMake90) && `What would make this a 90+: ${r.whatWouldMake90}`,
    `Recommended drill: ${json(r.focusDrill)}`,
    has(r.personalizedTip) && `Personalised tip: ${r.personalizedTip}`,
    has(r.nextStep) && `Coach note (next step): ${r.nextStep}`,
    "",
    RULES,
  ]);
}

function consistencyPrompt(input: CoachPromptInput, r: StoredConsistencyResult, techniqueName: string): string {
  return join([
    persona(input.profile),
    `Skill analyzed: ${techniqueName} (a consistency session of repeated reps)`,
    `Consistency score: ${r.consistencyScore}/100 (${r.consistencyRating})`,
    `Session score: ${r.sessionScore}/100`,
    `Reps detected: ${r.repsDetected}`,
    ...r.reps.map((p) => `Rep ${p.repNumber} (${p.startTime}–${p.endTime}): score ${p.score}, ${p.quality}. ${p.keyObservation}`),
    `Best rep: ${r.bestRep}. Worst rep: ${r.worstRep}`,
    r.whatVaries.length > 0 && `What varies: ${list(r.whatVaries)}`,
    r.whatStaysSolid.length > 0 && `What stays solid: ${list(r.whatStaysSolid)}`,
    has(r.varianceAnalysis) && `Variance analysis: ${r.varianceAnalysis}`,
    has(r.topFix?.issue) && `Top fix: ${r.topFix?.phase}: ${r.topFix?.issue} → ${r.topFix?.fix}`,
    has(r.coachVerdict) && `Coach verdict: ${r.coachVerdict}`,
    `Recommended drill: ${json(r.focusDrill)}`,
    has(r.nextStep) && `Next step: ${r.nextStep}`,
    "",
    RULES,
  ]);
}

/** System prompt for the coach chat, built from the stored analysis and server-side content. */
export function coachSystemPrompt(input: CoachPromptInput): string {
  const techniqueName = getTechnique(input.techniqueId)?.name ?? "the technique";
  return input.mode === "single"
    ? singlePrompt(input, input.outcome as StoredResult, techniqueName)
    : consistencyPrompt(input, input.outcome as StoredConsistencyResult, techniqueName);
}
