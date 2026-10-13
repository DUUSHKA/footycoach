import type { Level } from "@/content/schema";
import type { AnalysisRecord } from "@/lib/store/types";
import { scored } from "./score";

const LEVELS: Level[] = ["beginner", "intermediate", "advanced", "semi_pro", "professional", "elite"];
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Each technique's last 3 scored sessions, merged, newest 15 by createdAt (newest first). */
export function recentScores(records: AnalysisRecord[]): number[] {
  const seen = new Map<string, number>();
  return scored(records)
    .filter((s) => {
      const n = (seen.get(s.record.techniqueId) ?? 0) + 1;
      seen.set(s.record.techniqueId, n);
      return n <= 3;
    })
    .slice(0, 15)
    .map((s) => s.score);
}

export function recommendLevel(
  records: AnalysisRecord[],
  current: Level,
): { direction: "up" | "down"; to: Level; avg: number; n: number } | null {
  const scores = recentScores(records);
  const n = scores.length;
  if (n < 5) return null;
  const avg = mean(scores);
  const i = LEVELS.indexOf(current);
  const high = scores.filter((s) => s >= 78).length / n;
  const low = scores.filter((s) => s < 45).length / n;
  if (avg >= 75 && high >= 0.6 && i < LEVELS.length - 1) {
    return { direction: "up", to: LEVELS[i + 1], avg: Math.round(avg), n };
  }
  if (avg < 45 && low >= 0.6 && i > 0) return { direction: "down", to: LEVELS[i - 1], avg: Math.round(avg), n };
  return null;
}

export function levelProgress(
  records: AnalysisRecord[],
): { avgProgress: number; pctProgress: number; overall: number } | null {
  const scores = recentScores(records);
  if (scores.length < 3) return null;
  const avgProgress = Math.min(100, Math.round((mean(scores) / 75) * 100));
  const high = scores.filter((s) => s >= 78).length / scores.length;
  const pctProgress = Math.min(100, Math.round((high / 0.6) * 100));
  return { avgProgress, pctProgress, overall: Math.round((avgProgress + pctProgress) / 2) };
}

export function techniqueLevel(records: AnalysisRecord[], techniqueId: string): Level | null {
  const scores = scored(records)
    .filter((s) => s.record.techniqueId === techniqueId)
    .slice(0, 5)
    .map((s) => s.score);
  if (scores.length < 2) return null;
  const m = mean(scores);
  if (m >= 85) return "elite";
  if (m >= 75) return "professional";
  if (m >= 65) return "semi_pro";
  if (m >= 55) return "advanced";
  if (m >= 45) return "intermediate";
  return "beginner";
}
