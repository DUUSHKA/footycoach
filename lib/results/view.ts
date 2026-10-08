// Pure adapter from a stored analysis record (new outcome or legacy entry) to what the results screen shows.
import type { Level } from "@/content/schema";
import type { AnalysisOutcome, SingleResult } from "@/lib/engine/result";
import type { Measurements } from "@/lib/measure/types";
import type { AnalysisRecord } from "@/lib/store/types";

export type Fix = SingleResult["improvements"][number];
export type Row = { label: string; value: string };

export type Cue = SingleResult["replayCues"][number];

/** Full-analysis fields that legacy records never had. */
export type Detail = {
  summary: string;
  confidenceReason: string;
  insufficientEvidence: boolean;
  checklistItemsVisible: number;
  timing: SingleResult["timingAnalysis"];
  ballContact: SingleResult["ballContact"];
  spaceAwareness?: NonNullable<SingleResult["spaceAwareness"]>;
  bodyMechanics: SingleResult["bodyMechanics"];
  keyDeltas: string[];
  replayCues: Cue[];
};

export type ResultsView = {
  status: "ok" | "refilm" | "legacy";
  techniqueId: string;
  levelLabel: string;
  score: number;
  delta?: number;
  confidence?: number;
  phases: { name: string; score: number }[];
  fixes: Fix[];
  strengths: string[];
  proSimilarities: string[];
  measurements?: Row[];
  matchedProId?: string;
  contactAt?: string;
  drill?: SingleResult["focusDrill"];
  whatWouldMake90?: string;
  nextStep?: string;
  personalizedTip?: string;
  refilm?: { reason: string; filmingTips: string[] };
  detail?: Detail;
};

const LEVEL_LABELS: Record<Level, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  semi_pro: "Semi-pro",
  professional: "Professional",
  elite: "Elite",
};

type Stored = Extract<AnalysisOutcome, { status: "ok" | "refilm" }>;
type Legacy = { score: number; phaseScores?: Record<string, number>; strengths?: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function asLegacy(r: AnalysisRecord): Legacy | null {
  if (!r.legacy || !isObj(r.result) || typeof r.result.score !== "number") return null;
  return r.result as Legacy;
}

function asStored(r: AnalysisRecord): Stored | null {
  if (r.legacy || !isObj(r.result)) return null;
  const o = r.result as { status?: unknown; result?: unknown };
  if (o.status !== "ok" && o.status !== "refilm") return null;
  if (!isObj(o.result) || typeof o.result.overallScore !== "number") return null;
  return r.result as Stored;
}

function scoreOf(r: AnalysisRecord): number | undefined {
  return asLegacy(r)?.score ?? asStored(r)?.result.overallScore;
}

const phasesOf = (p: Record<string, number> | undefined) =>
  Object.entries(p ?? {}).map(([name, score]) => ({ name, score }));

const deg = (v: number) => `${v}°`;

function measurementRows(m: Measurements): Row[] {
  const rows: [string, number | null, (v: number) => string][] = [
    ["Torso lean at setup", m.torsoLeanSetup, deg],
    ["Torso lean at action", m.torsoLeanAction, deg],
    ["Torso lean at follow-through", m.torsoLeanFollow, deg],
    ["Left knee at action", m.leftKneeAction, deg],
    ["Right knee at action", m.rightKneeAction, deg],
    ["Torso twist at action", m.twistAction, deg],
    ["Arm spread at action", m.armSpreadAction, (v) => `${v} × shoulder width`],
    ["Head tilt at action", m.headTiltAction, deg],
  ];
  return [
    ...rows.flatMap(([label, v, fmt]) => (v === null ? [] : [{ label, value: fmt(v) }])),
    { label: "Tracking", value: `${m.framesTracked} of ${m.framesTotal} frames` },
  ];
}

export function toView(record: AnalysisRecord, previous?: AnalysisRecord): ResultsView | null {
  const prevScore = previous ? scoreOf(previous) : undefined;
  const base = { techniqueId: record.techniqueId, levelLabel: LEVEL_LABELS[record.level] ?? "Intermediate" };
  const withDelta = (score: number) => (prevScore === undefined ? {} : { delta: score - prevScore });

  const legacy = asLegacy(record);
  if (legacy) {
    return {
      ...base,
      status: "legacy",
      score: legacy.score,
      ...withDelta(legacy.score),
      phases: phasesOf(legacy.phaseScores),
      fixes: [],
      strengths: legacy.strengths ?? [],
      proSimilarities: [],
    };
  }

  const stored = asStored(record);
  if (!stored) return null;
  const r = stored.result as Stored["result"] & { matchedProId?: string; measurements?: Measurements };
  return {
    ...base,
    status: stored.status,
    score: r.overallScore,
    ...withDelta(r.overallScore),
    confidence: r.confidenceScore,
    phases: phasesOf(r.phaseScores),
    fixes: r.improvements ?? [],
    strengths: r.strengths ?? [],
    proSimilarities: r.proSimilarities ?? [],
    ...(r.measurements ? { measurements: measurementRows(r.measurements) } : {}),
    ...(r.matchedProId ? { matchedProId: r.matchedProId } : {}),
    contactAt: r.contactAt,
    drill: r.focusDrill,
    whatWouldMake90: r.whatWouldMake90,
    nextStep: r.nextStep,
    personalizedTip: r.personalizedTip,
    detail: {
      summary: r.summary,
      confidenceReason: r.confidenceReason,
      insufficientEvidence: r.insufficientEvidence,
      checklistItemsVisible: r.checklistItemsVisible,
      timing: r.timingAnalysis,
      ballContact: r.ballContact,
      ...(r.spaceAwareness ? { spaceAwareness: r.spaceAwareness } : {}),
      bodyMechanics: r.bodyMechanics,
      keyDeltas: r.keyDeltas ?? [],
      replayCues: r.replayCues ?? [],
    },
    ...(stored.status === "refilm"
      ? { refilm: { reason: stored.reason, filmingTips: stored.filmingTips.slice(0, 4) } }
      : {}),
  };
}
