// Kept apart from stats.ts so the drill library only loads with the Progress Gaps tab.
import type { Drill } from "@/content/schema";
import type { TechniqueSummary } from "@/content/client";
import { drills } from "@/content/drills";
import type { TechniqueStats } from "./stats";

export function weakest(
  stats: Map<string, TechniqueStats>,
  index: TechniqueSummary[],
  n = 3,
): { techniqueId: string; best: number; drills: Drill[] }[] {
  return index
    .flatMap((t) => {
      const s = stats.get(t.id);
      return s ? [{ techniqueId: t.id, best: s.best }] : [];
    })
    .sort((a, b) => a.best - b.best)
    .slice(0, n)
    .map((w) => ({
      ...w,
      drills: (drills as readonly Drill[]).filter((d) => d.techniqueIds.includes(w.techniqueId)).slice(0, 2),
    }));
}
