import { techniqueIndex } from "@/content/client";
import type { CategoryId, Drill } from "@/content/schema";
import { dayKey } from "@/lib/progress/dates";
import type { DrillCompletion } from "@/lib/store/types";

export type Difficulty = Drill["difficulty"];
export const DIFFICULTIES: readonly Difficulty[] = ["Beginner", "Intermediate", "Advanced", "Expert"];

const categoryByTechnique = new Map(techniqueIndex.map((t) => [t.id, t.category]));

/** Drills carry no category; it is the category of the first technique they train. */
export const drillCategory = (d: Drill): CategoryId | undefined => categoryByTechnique.get(d.techniqueIds[0]);

export function filterDrills(
  drills: readonly Drill[],
  f: { category?: CategoryId; difficulty?: Difficulty },
): Drill[] {
  return drills.filter(
    (d) => (!f.category || drillCategory(d) === f.category) && (!f.difficulty || d.difficulty === f.difficulty),
  );
}

export function drillsForTechnique(drills: readonly Drill[], techniqueId: string, n: number): Drill[] {
  return drills.filter((d) => d.techniqueIds.includes(techniqueId)).slice(0, n);
}

export type CompletionStats = { count: number; lastAt?: string; doneToday: boolean };

/** Completions are keyed by drill id, so list order never matters. */
export function completionStats(
  completions: readonly Pick<DrillCompletion, "drillId" | "completedAt">[],
  drillId: string,
  today: Date,
): CompletionStats {
  const mine = completions.filter((c) => c.drillId === drillId);
  const lastAt = mine.reduce<string | undefined>((m, c) => (!m || c.completedAt > m ? c.completedAt : m), undefined);
  const todayKey = dayKey(today.toISOString());
  return { count: mine.length, lastAt, doneToday: mine.some((c) => dayKey(c.completedAt) === todayKey) };
}
