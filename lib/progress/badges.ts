// The one badge rule set. Rules read best scores from techniqueStats (legacy, single and consistency alike).
import { techniqueIndex } from "@/content/client";
import type { CategoryId } from "@/content/schema";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import { scored } from "./score";
import { techniqueStats } from "./stats";

export interface BadgeInfo {
  id: string;
  name: string;
  description: string;
}

export const BADGES: BadgeInfo[] = [
  { id: "finisher", name: "Clinical finisher", description: "Gold on 3 shooting techniques" },
  { id: "magician", name: "Ball magician", description: "Gold on 3 dribbling techniques" },
  { id: "metronome", name: "The metronome", description: "Gold on 2 passing techniques" },
  { id: "silk", name: "Silk first touch", description: "Gold on 2 first touch techniques" },
  { id: "elite", name: "Elite player", description: "Elite (90+) on any 3 techniques" },
  { id: "complete", name: "Complete player", description: "Silver on 10 or more techniques" },
  { id: "dedicated", name: "Dedicated", description: "Log 20 or more scored sessions" },
  { id: "sniper", name: "Top corner sniper", description: "Elite on any shooting technique" },
  { id: "dribbler", name: "Street footballer", description: "Gold on Elastico and Roulette" },
  { id: "creator", name: "The creator", description: "Gold on every passing technique" },
];

const GOLD = 75;
const ELITE = 90;
const SILVER = 60;

const inCategory = (c: CategoryId) => techniqueIndex.filter((t) => t.category === c).map((t) => t.id);
const known = techniqueIndex.map((t) => t.id);

type Best = (id: string) => number;
const countAt = (best: Best, ids: string[], min: number) => ids.filter((i) => best(i) >= min).length;

interface Rule {
  id: string;
  check: (best: Best, sessions: number) => boolean;
}

const RULES: Rule[] = [
  { id: "finisher", check: (b) => countAt(b, inCategory("shooting"), GOLD) >= 3 },
  { id: "magician", check: (b) => countAt(b, inCategory("dribbling"), GOLD) >= 3 },
  { id: "metronome", check: (b) => countAt(b, inCategory("passing"), GOLD) >= 2 },
  { id: "silk", check: (b) => countAt(b, inCategory("first_touch"), GOLD) >= 2 },
  { id: "elite", check: (b) => countAt(b, known, ELITE) >= 3 },
  { id: "complete", check: (b) => countAt(b, known, SILVER) >= 10 },
  { id: "dedicated", check: (_b, sessions) => sessions >= 20 },
  { id: "sniper", check: (b) => countAt(b, inCategory("shooting"), ELITE) >= 1 },
  { id: "dribbler", check: (b) => b("elastico") >= GOLD && b("roulette") >= GOLD },
  { id: "creator", check: (b) => inCategory("passing").every((i) => b(i) >= GOLD) },
];

/** Badge ids the records currently justify, in catalogue order. */
export function deriveBadges(records: AnalysisRecord[]): string[] {
  const stats = techniqueStats(records);
  const best: Best = (id) => stats.get(id)?.best ?? 0;
  const sessions = scored(records).length;
  return RULES.filter((r) => r.check(best, sessions)).map((r) => r.id);
}

/** Stores derived badges not yet earned and returns the new ids. Earned badges are never taken back. */
export async function awardNewBadges(store: Store): Promise<string[]> {
  const [records, stored] = await Promise.all([store.analyses.list(), store.badges.list()]);
  const have = new Set(stored.map((b) => b.badgeId));
  const fresh = deriveBadges(records).filter((id) => !have.has(id));
  for (const id of fresh) await store.badges.award(id);
  return fresh;
}
