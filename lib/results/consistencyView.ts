// Pure adapter from a stored consistency record to what the consistency results screen shows.
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";
import type { AnalysisOutcome } from "@/lib/engine/result";
import type { AnalysisRecord } from "@/lib/store/types";

type Raw = StoredConsistencyResult;
type TopFix = NonNullable<Raw["topFix"]>;

export type RepView = {
  number: number;
  startTime: string;
  endTime: string;
  score: number;
  quality: string;
  keyObservation: string;
  tag?: "Best" | "Weakest";
};

export type ConsistencyView = {
  status: "ok" | "refilm";
  techniqueId: string;
  /** How good the reps were: the one score used in history, progress and compare. */
  score: number;
  /** How alike the reps were; `rating` puts it in words. */
  consistency: number;
  rating: string;
  delta?: number;
  confidence: number;
  confidenceReason: string;
  repsDetected: number;
  reps: RepView[];
  whatVaries: string[];
  whatStaysSolid: string[];
  varianceAnalysis: string;
  coachVerdict: string;
  drill: Raw["focusDrill"];
  /** Empty when the fix already says it (sessions saved before topFix existed). */
  nextStep: string;
  fix?: TopFix;
  /** Start time of the weakest rep, where the fix is easiest to see. */
  fixAt?: string;
  refilm?: { reason: string; filmingTips: string[] };
};

type Stored = Extract<AnalysisOutcome<Raw>, { status: "ok" | "refilm" }>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function asStored(r: AnalysisRecord): Stored | null {
  if (r.mode !== "consistency" || r.legacy || !isObj(r.result)) return null;
  const o = r.result as { status?: unknown; result?: unknown };
  if (o.status !== "ok" && o.status !== "refilm") return null;
  if (!isObj(o.result) || !Array.isArray(o.result.reps)) return null;
  if (typeof o.result.sessionScore !== "number" || typeof o.result.consistencyScore !== "number") return null;
  return r.result as Stored;
}

/**
 * False for a session that found no reps (a refilm with an empty rep list): its scores are
 * placeholders, so it is not a fair "previous" session. Unreadable records stay comparable.
 */
export function isComparableConsistency(record: AnalysisRecord): boolean {
  const o = record.result as { status?: unknown; result?: { reps?: unknown } } | null;
  if (!isObj(o) || o.status !== "refilm") return true;
  const reps = isObj(o.result) ? o.result.reps : undefined;
  return !(Array.isArray(reps) && reps.length === 0);
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function tagOf(n: number, r: Raw): RepView["tag"] {
  if (n === r.bestRep) return "Best";
  if (n === r.worstRep && r.reps.length > 1) return "Weakest";
  return undefined;
}

const filled = (s: string | undefined): s is string => typeof s === "string" && s.trim().length > 0;

/** The stored fix; older sessions have none, so theirs is what varies plus the next step. */
function fixOf(r: Raw): { fix: TopFix; fromNextStep: boolean } | null {
  if (r.reps.length === 0) return null;
  if (filled(r.topFix?.issue) && filled(r.topFix?.fix)) return { fix: r.topFix, fromNextStep: false };
  const varies = r.whatVaries?.[0];
  return filled(varies) && filled(r.nextStep)
    ? { fix: { phase: "", issue: varies, fix: r.nextStep }, fromNextStep: true }
    : null;
}

export function toConsistencyView(record: AnalysisRecord, previous?: AnalysisRecord): ConsistencyView | null {
  const stored = asStored(record);
  if (!stored) return null;
  const r = stored.result;
  const prev = previous && isComparableConsistency(previous) ? asStored(previous)?.result.sessionScore : undefined;
  const top = fixOf(r);
  const weakest = r.reps.find((rep) => rep.repNumber === r.worstRep);
  return {
    status: stored.status,
    techniqueId: record.techniqueId,
    score: r.sessionScore,
    consistency: r.consistencyScore,
    rating: sentence(r.consistencyRating),
    ...(prev === undefined ? {} : { delta: r.sessionScore - prev }),
    confidence: r.confidenceScore,
    confidenceReason: r.confidenceReason,
    repsDetected: r.repsDetected,
    reps: r.reps.map((rep) => {
      const tag = tagOf(rep.repNumber, r);
      return {
        number: rep.repNumber,
        startTime: rep.startTime,
        endTime: rep.endTime,
        score: rep.score,
        quality: sentence(rep.quality),
        keyObservation: rep.keyObservation,
        ...(tag ? { tag } : {}),
      };
    }),
    whatVaries: r.whatVaries ?? [],
    whatStaysSolid: r.whatStaysSolid ?? [],
    varianceAnalysis: r.varianceAnalysis,
    coachVerdict: r.coachVerdict,
    drill: r.focusDrill,
    nextStep: top?.fromNextStep ? "" : r.nextStep,
    ...(top ? { fix: top.fix, ...(weakest ? { fixAt: weakest.startTime } : {}) } : {}),
    ...(stored.status === "refilm"
      ? { refilm: { reason: stored.reason, filmingTips: stored.filmingTips.slice(0, 4) } }
      : {}),
  };
}
