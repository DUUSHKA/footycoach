import type { AnalysisRecord } from "@/lib/store/types";
import { modeKey, scored } from "./score";

export type TrendSeries = { techniqueId: string; points: { at: string; score: number }[] };

const MAX_POINTS = 12;

/**
 * Scores over time for the last-trained technique that has at least two single-rep sessions, oldest first.
 * Several-rep sessions are scored differently, so they never join the line.
 */
export function trendSeries(records: AnalysisRecord[]): TrendSeries | null {
  const singles = scored(records).filter((s) => modeKey(s.record) === "single");
  for (const techniqueId of new Set(singles.map((s) => s.record.techniqueId))) {
    const own = singles.filter((s) => s.record.techniqueId === techniqueId);
    if (own.length < 2) continue;
    const points = own.slice(0, MAX_POINTS).map((s) => ({ at: s.record.createdAt, score: s.score }));
    return { techniqueId, points: points.reverse() };
  }
  return null;
}
