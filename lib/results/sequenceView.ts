// Pure adapter from a stored sequence record to what the sequence results screen shows.
import type { Marker } from "@/components/ui/VideoPlayer";
import { techniqueIndex } from "@/content/client";
import type { StoredSequenceResult } from "@/lib/engine/sequence/result";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { SEQUENCE_ID, SEQUENCE_PHASES, SEQUENCE_PHASE_LABELS } from "@/lib/sequence/ids";
import type { AnalysisRecord } from "@/lib/store/types";
import { parseTimestamp } from "@/lib/time";

type Raw = StoredSequenceResult;

export type SequenceTechniqueView = {
  number: number;
  techniqueId: string;
  name: string;
  emoji: string;
  startTime: string;
  endTime: string;
  score: number;
  quality: string;
  keyObservation: string;
  improvement: string;
  phases: { name: string; score: number }[];
  weakest?: true;
};

export type TransitionView = { from: string; to: string; quality: string; score: number; observation: string };

export type SequenceView = {
  status: "ok" | "refilm";
  techniqueId: string;
  score: number;
  rating: string;
  confidence: number;
  confidenceReason: string;
  coachSummary: string;
  flowAnalysis: string;
  techniques: SequenceTechniqueView[];
  transitions: TransitionView[];
  strengths: string[];
  improvements: string[];
  refilm?: { reason: string; filmingTips: string[] };
};

type Stored = Extract<AnalysisOutcome<Raw>, { status: "ok" | "refilm" }>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function asStored(r: AnalysisRecord): Stored | null {
  if (r.mode !== "sequence" || r.legacy || !isObj(r.result)) return null;
  const o = r.result as { status?: unknown; result?: unknown };
  if (o.status !== "ok" && o.status !== "refilm") return null;
  if (!isObj(o.result) || typeof o.result.overallScore !== "number" || !Array.isArray(o.result.skills)) return null;
  return r.result as Stored;
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Index of the first lowest-scoring technique, or -1 when there are none. */
function weakestIndex(skills: Raw["skills"]): number {
  return skills.reduce((low, s, i) => (low === -1 || s.score < skills[low].score ? i : low), -1);
}

export function toSequenceView(record: AnalysisRecord): SequenceView | null {
  const stored = asStored(record);
  if (!stored) return null;
  const r = stored.result;
  // Ruling 5a-4: a weakest technique only exists when two or more were detected.
  const weakest = r.skills.length >= 2 ? weakestIndex(r.skills) : -1;
  const techniques: SequenceTechniqueView[] = r.skills.map((s, i) => {
    const tech = techniqueIndex.find((t) => t.id === s.techniqueId);
    return {
      number: i + 1,
      techniqueId: s.techniqueId,
      name: tech?.name ?? s.techniqueId,
      emoji: tech?.emoji ?? "",
      startTime: s.startTime,
      endTime: s.endTime,
      score: s.score,
      quality: sentence(s.quality),
      keyObservation: s.keyObservation,
      improvement: s.improvement,
      phases: SEQUENCE_PHASES.map((p) => ({ name: SEQUENCE_PHASE_LABELS[p], score: s.phaseScores[p] })),
      ...(i === weakest ? { weakest: true as const } : {}),
    };
  });
  const nameAt = (n: number) => techniques[n - 1]?.name;
  const transitions = r.transitions.flatMap((t) => {
    const from = nameAt(t.fromSkill);
    const to = nameAt(t.toSkill);
    if (!from || !to) return [];
    return [{ from, to, quality: sentence(t.quality), score: t.score, observation: t.observation }];
  });
  return {
    status: stored.status,
    techniqueId: SEQUENCE_ID,
    score: r.overallScore,
    rating: sentence(r.sequenceRating),
    confidence: r.confidenceScore,
    confidenceReason: r.confidenceReason,
    coachSummary: r.coachSummary,
    flowAnalysis: r.flowAnalysis,
    techniques,
    transitions,
    strengths: r.strengths ?? [],
    improvements: r.improvements ?? [],
    ...(stored.status === "refilm"
      ? { refilm: { reason: stored.reason, filmingTips: stored.filmingTips.slice(0, 4) } }
      : {}),
  };
}

type Timed = Pick<SequenceTechniqueView, "startTime" | "endTime">;

/**
 * Start time in seconds when the technique's times are usable: both parse, both fit the clip
 * (when its length is known) and the end is not before the start. Otherwise null.
 */
export function techniqueStart(t: Timed, durationSec?: number): number | null {
  const start = parseTimestamp(t.startTime);
  const end = parseTimestamp(t.endTime);
  if (start === null || end === null || end < start) return null;
  if (durationSec !== undefined && end > durationSec) return null;
  return start;
}

/** One marker per technique at its start; the weakest is a fix marker. Unusable times are skipped. */
export function buildSequenceMarkers(techniques: SequenceTechniqueView[], durationSec?: number): Marker[] {
  return techniques.flatMap((t) => {
    const sec = techniqueStart(t, durationSec);
    if (sec === null) return [];
    const kind: Marker["kind"] = t.weakest ? "fix" : "contact";
    return [{ id: `skill-${t.number}`, timeSec: sec, label: t.name, kind }];
  });
}
