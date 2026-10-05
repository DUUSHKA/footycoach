import { techniqueIndex } from "@/content/client";
import type { CategoryId } from "@/content/schema";
import type { AnalysisRecord } from "./types";

const GOLD = 75;
const ELITE = 90;
const BRONZE = 60;

const inCategory = (c: CategoryId) => techniqueIndex.filter((t) => t.category === c).map((t) => t.id);

type Best = (id: string) => number;
interface Rule { id: string; check: (best: Best, ids: string[], sessions: number) => boolean }

const countAt = (best: Best, ids: string[], min: number) => ids.filter((i) => best(i) >= min).length;
const known = techniqueIndex.map((t) => t.id);

// Port of META_BADGES in old/app/lib/storage.ts (old category firsttouch is first_touch).
const RULES: Rule[] = [
  { id: "finisher", check: (b) => countAt(b, inCategory("shooting"), GOLD) >= 3 },
  { id: "magician", check: (b) => countAt(b, inCategory("dribbling"), GOLD) >= 3 },
  { id: "metronome", check: (b) => countAt(b, inCategory("passing"), GOLD) >= 2 },
  { id: "silk", check: (b) => countAt(b, inCategory("first_touch"), GOLD) >= 2 },
  { id: "elite", check: (b) => countAt(b, known, ELITE) >= 3 },
  { id: "complete", check: (b) => countAt(b, known, BRONZE) >= 10 },
  { id: "dedicated", check: (_b, _i, sessions) => sessions >= 20 },
  { id: "sniper", check: (b) => countAt(b, inCategory("shooting"), ELITE) >= 1 },
  { id: "dribbler", check: (b) => b("elastico") >= GOLD && b("roulette") >= GOLD },
  { id: "creator", check: (b) => inCategory("passing").every((i) => b(i) >= GOLD) },
];

/** Recompute earned badge ids from analyses (shot analyses are ignored). */
export function deriveBadges(analyses: AnalysisRecord[]): string[] {
  const bests = new Map<string, number>();
  let sessions = 0;
  for (const a of analyses) {
    if (a.mode === "shot") continue;
    sessions += 1;
    const score = (a.result as { score?: unknown } | null)?.score;
    if (typeof score === "number") bests.set(a.techniqueId, Math.max(bests.get(a.techniqueId) ?? 0, score));
  }
  const best: Best = (id) => bests.get(id) ?? 0;
  return RULES.filter((r) => r.check(best, known, sessions)).map((r) => r.id);
}

