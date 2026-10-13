// The one score rule: single, consistency and legacy records all read through scoreOf.
import { isComparableConsistency } from "@/lib/results/consistencyView";
import type { AnalysisRecord } from "@/lib/store/types";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Legacy records predate modes and count as single. */
export const modeKey = (r: Pick<AnalysisRecord, "mode" | "legacy">): "single" | "consistency" | null =>
  r.legacy ? "single" : r.mode === "single" || r.mode === "consistency" ? r.mode : null;

export function scoreOf(r: AnalysisRecord): number | null {
  if (!isObj(r.result)) return null;
  if (r.legacy) return num(r.result.score) ? r.result.score : null;
  const status = r.result.status;
  if (status !== "ok" && status !== "refilm") return null;
  const inner = r.result.result;
  if (!isObj(inner)) return null;
  if (r.mode === "single") {
    const s = inner.overallScore;
    // A refilm only counts when it still carries a real score.
    return num(s) && (status === "ok" || s > 0) ? s : null;
  }
  if (r.mode === "consistency") {
    if (!isComparableConsistency(r)) return null;
    const s = inner.sessionScore;
    return num(s) && (status === "ok" || s > 0) ? s : null;
  }
  return null;
}

/** Scorable records, newest first by createdAt. */
export function scored(records: AnalysisRecord[]): { record: AnalysisRecord; score: number }[] {
  return records
    .flatMap((record) => {
      const score = scoreOf(record);
      return score === null ? [] : [{ record, score }];
    })
    .sort((a, b) => b.record.createdAt.localeCompare(a.record.createdAt));
}

/**
 * The one "previous session" rule: the newest scored record of the same technique and mode that is older than
 * `record` (pass createdAt = now for a record that is not saved yet).
 */
export function previousScored(
  records: AnalysisRecord[],
  record: Pick<AnalysisRecord, "id" | "techniqueId" | "mode" | "legacy" | "createdAt">,
): { record: AnalysisRecord; score: number } | undefined {
  const mode = modeKey(record);
  return scored(records).find(
    (s) =>
      s.record.id !== record.id &&
      s.record.techniqueId === record.techniqueId &&
      modeKey(s.record) === mode &&
      s.record.createdAt < record.createdAt,
  );
}
