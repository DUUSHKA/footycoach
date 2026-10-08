import type { ClipManifest } from "@/eval/manifest.schema";
import type { AnalysisOutcome } from "@/lib/engine/result";

export type Status = AnalysisOutcome["status"];

export interface ClipVerdict {
  pass: boolean;
  /** Counted as neither pass nor fail (consistency clips until phase 3). */
  skipped?: boolean;
  majorityStatus: Status | null;
  medianScore?: number;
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
export function majorityStatus(outcomes: AnalysisOutcome[]): Status | null {
  const counts = new Map<Status, number>();
  for (const o of outcomes) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) return null;
  return ranked[0][0];
}

/** "m:ss", "m:ss.s" or plain seconds. NaN when unparseable. */
export function parseTimestamp(t: string): number {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(t);
  if (!m) return NaN;
  return (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
}

type Scored = Extract<AnalysisOutcome, { status: "ok" }>;

export function clipPasses(
  manifest: ClipManifest,
  outcomes: AnalysisOutcome[],
  signals: { slowMoFactor: number | null }[] = [],
): ClipVerdict {
  if (manifest.case === "consistency") {
    return { pass: false, skipped: true, majorityStatus: null, reasons: ["reps not evaluated until phase 3"] };
  }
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

  const oks = outcomes.filter((o): o is Scored => o.status === "ok");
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
    contactHit = Math.abs(got - expected.contactAt) <= CONTACT_TOLERANCE_SEC;
  }
  return verdict({ medianScore, ...(contactHit === undefined ? {} : { contactHit }) });
}

export function baselineMedian(manifest: ClipManifest): number | undefined {
  const scores = (manifest.baseline?.runs ?? []).flatMap((r) => (r.score === undefined ? [] : [r.score]));
  return median(scores);
}
