import type { ClipManifest } from "@/eval/manifest.schema";
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";
import type { AnyOutcome } from "@/lib/engine/modes";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { parseTimestamp } from "@/lib/time";

export type Status = AnalysisOutcome["status"];

export interface ClipVerdict {
  pass: boolean;
  majorityStatus: Status | null;
  /** Median overallScore (single) or sessionScore (consistency) over ok runs. */
  medianScore?: number;
  /** Consistency clips only: median repsDetected over ok runs. */
  medianReps?: number;
  /** Only set when the manifest has expected.contactAt. */
  contactHit?: boolean;
  reasons: string[];
}

export const CONTACT_TOLERANCE_SEC = 0.3;

export function median(nums: number[]): number | undefined {
  if (!nums.length) return undefined;
  const s = [...nums].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Status held by strictly more runs than any other; null on a tie. */
export function majorityStatus(outcomes: AnyOutcome[]): Status | null {
  const counts = new Map<Status, number>();
  for (const o of outcomes) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) return null;
  return ranked[0][0];
}

type Scored = Extract<AnalysisOutcome, { status: "ok" }>;
type ScoredConsistency = { status: "ok"; result: StoredConsistencyResult };

// An ok run carries the result shape of the mode that produced it; these narrow by that shape.
const isSingleOk = (o: AnyOutcome): o is Scored => o.status === "ok" && "overallScore" in o.result;
const isConsistencyOk = (o: AnyOutcome): o is ScoredConsistency => o.status === "ok" && "repsDetected" in o.result;

export function clipPasses(
  manifest: ClipManifest,
  outcomes: AnyOutcome[],
  signals: { slowMoFactor: number | null }[] = [],
): ClipVerdict {
  return manifest.mode === "consistency"
    ? consistencyPasses(manifest, outcomes)
    : singlePasses(manifest, outcomes, signals);
}

/** Consistency clip: majority status, median repsDetected over ok runs, scoreRange on median sessionScore. */
function consistencyPasses(manifest: ClipManifest, outcomes: AnyOutcome[]): ClipVerdict {
  const reasons: string[] = [];
  const majority = majorityStatus(outcomes);
  const verdict = (extra: Partial<ClipVerdict> = {}): ClipVerdict => ({
    pass: reasons.length === 0,
    majorityStatus: majority,
    reasons,
    ...extra,
  });
  if (!outcomes.length) {
    reasons.push("no runs");
    return verdict();
  }
  if (majority === null) {
    reasons.push("no majority status");
    return verdict();
  }
  const { expected } = manifest;
  if (majority !== expected.status) reasons.push(`expected status ${expected.status}, got ${majority}`);
  if (majority !== "ok") return verdict();

  const oks = outcomes.filter(isConsistencyOk);
  const medianReps = median(oks.map((o) => o.result.repsDetected));
  const medianScore = median(oks.map((o) => o.result.sessionScore));
  if (expected.reps !== undefined && medianReps !== expected.reps) {
    reasons.push(`median reps ${medianReps}, expected ${expected.reps}`);
  }
  if (expected.scoreRange && medianScore !== undefined) {
    const [lo, hi] = expected.scoreRange;
    if (medianScore < lo || medianScore > hi) reasons.push(`median score ${medianScore} outside ${lo}-${hi}`);
  }
  return verdict({ medianReps, medianScore });
}

function singlePasses(
  manifest: ClipManifest,
  outcomes: AnyOutcome[],
  signals: { slowMoFactor: number | null }[],
): ClipVerdict {
  const reasons: string[] = [];
  const majority = majorityStatus(outcomes);
  const verdict = (extra: Partial<ClipVerdict> = {}): ClipVerdict => ({
    pass: reasons.length === 0,
    majorityStatus: majority,
    reasons,
    ...extra,
  });
  if (!outcomes.length) {
    reasons.push("no runs");
    return verdict();
  }
  if (majority === null) {
    reasons.push("no majority status");
    return verdict();
  }
  const { expected } = manifest;
  if (majority !== expected.status) reasons.push(`expected status ${expected.status}, got ${majority}`);
  if (expected.slowMotion) {
    const fired = signals.filter((s) => s.slowMoFactor !== null).length;
    if (fired * 2 <= outcomes.length) reasons.push("slow-motion pre-check did not fire in the majority of runs");
  }
  if (majority !== "ok") return verdict();

  const oks = outcomes.filter(isSingleOk);
  const medianScore = median(oks.map((o) => o.result.overallScore));
  // The run whose score is nearest the reported median (tie -> lower score); its text is what
  // mustMention and contactAt check. With an odd count this is the exact median run.
  const target = medianScore ?? 0;
  const medianRun = [...oks].sort(
    (a, b) =>
      Math.abs(a.result.overallScore - target) - Math.abs(b.result.overallScore - target) ||
      a.result.overallScore - b.result.overallScore,
  )[0];

  if (expected.scoreRange && medianScore !== undefined) {
    const [lo, hi] = expected.scoreRange;
    if (medianScore < lo || medianScore > hi) reasons.push(`median score ${medianScore} outside ${lo}-${hi}`);
  }
  for (const term of expected.mustMention ?? []) {
    const text = medianRun.result.improvements
      .map((i) => `${i.phase} ${i.issue} ${i.fix} ${i.proComparison}`)
      .join(" ")
      .toLowerCase();
    if (!text.includes(term.toLowerCase())) reasons.push(`improvements do not mention "${term}"`);
  }
  let contactHit: boolean | undefined;
  if (expected.contactAt !== undefined) {
    const got = parseTimestamp(medianRun.result.contactAt);
    contactHit = got !== null && Math.abs(got - expected.contactAt) <= CONTACT_TOLERANCE_SEC;
  }
  return verdict({ medianScore, ...(contactHit === undefined ? {} : { contactHit }) });
}

export function baselineMedian(manifest: ClipManifest): number | undefined {
  const scores = (manifest.baseline?.runs ?? []).flatMap((r) => (r.score === undefined ? [] : [r.score]));
  return median(scores);
}
