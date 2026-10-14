import type { ClipManifest } from "@/eval/manifest.schema";
import type { StoredShotResult } from "@/lib/engine/shot/result";
import type { AnyOutcome } from "@/lib/engine/modes";
import { parseTimestamp } from "@/lib/time";
import { majorityStatus, median, type ClipVerdict } from "./score";

type ScoredShot = { status: "ok"; result: StoredShotResult };
const isShotOk = (o: AnyOutcome): o is ScoredShot => o.status === "ok" && "zone" in o.result;

// Float error at the exact tolerance (1.3 - 1.2 > 0.1) must not fail a run.
const EPSILON = 1e-9;

const within = (got: number | null, want: number | undefined, tol: number) =>
  want === undefined || (got !== null && Math.abs(got - want) <= tol + EPSILON);

/** Most common value; the first seen wins a tie. */
function mode<T>(values: T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T | undefined;
  for (const [v, n] of counts) if (best === undefined || n > counts.get(best)!) best = v;
  return best;
}

const parsed = (xs: (number | null)[]) => xs.filter((x): x is number => x !== null);

/**
 * Shot clip: majority status; an ok run passes when the zone matches (when given) and both
 * times are within toleranceSec of the hand-marked ones (when given); most ok runs must pass.
 * Reported: the most common zone, median model times, median absolute timing errors.
 */
export function shotPasses(manifest: ClipManifest, outcomes: AnyOutcome[]): ClipVerdict {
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

  const oks = outcomes.filter(isShotOk);
  const contacts = oks.map((o) => parseTimestamp(o.result.contactTime));
  const arrivals = oks.map((o) => parseTimestamp(o.result.arrivalTime));
  const tol = expected.toleranceSec;
  const passing = oks.filter(
    (o, i) =>
      (expected.zone === undefined || o.result.zone === expected.zone) &&
      within(contacts[i], expected.contactTime, tol) &&
      within(arrivals[i], expected.arrivalTime, tol),
  ).length;
  if (passing * 2 <= oks.length) {
    reasons.push(`zone/timing: ${passing} of ${oks.length} ok runs matched (tolerance ${tol} s)`);
  }
  const error = (xs: (number | null)[], want: number | undefined) =>
    want === undefined ? undefined : median(parsed(xs).map((x) => Math.abs(x - want)));
  return verdict({
    zone: mode(oks.map((o) => o.result.zone)),
    contactSec: median(parsed(contacts)),
    arrivalSec: median(parsed(arrivals)),
    contactErrorSec: error(contacts, expected.contactTime),
    arrivalErrorSec: error(arrivals, expected.arrivalTime),
  });
}
