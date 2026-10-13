import { CategoryIdSchema, type CategoryId, type Drill } from "@/content/schema";
import type { TechniqueSummary } from "@/content/client";
import { drills } from "@/content/drills";
import type { AnalysisRecord } from "@/lib/store/types";
import { modeKey, scored } from "./score";

export interface TechniqueStats {
  techniqueId: string;
  best: number;
  latest: number;
  avg: number;
  count: number;
  /** Latest minus the previous scored session of the same mode; null when none. */
  trend: number | null;
  lastAt: string;
}

export function techniqueStats(records: AnalysisRecord[]): Map<string, TechniqueStats> {
  const byTechnique = new Map<string, ReturnType<typeof scored>>();
  for (const s of scored(records)) {
    const list = byTechnique.get(s.record.techniqueId) ?? [];
    list.push(s);
    byTechnique.set(s.record.techniqueId, list);
  }
  const out = new Map<string, TechniqueStats>();
  for (const [techniqueId, list] of byTechnique) {
    const [first] = list;
    const mode = modeKey(first.record);
    const prev = list.slice(1).find((s) => modeKey(s.record) === mode);
    const scores = list.map((s) => s.score);
    out.set(techniqueId, {
      techniqueId,
      best: Math.max(...scores),
      latest: first.score,
      avg: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      count: list.length,
      trend: prev ? first.score - prev.score : null,
      lastAt: first.record.createdAt,
    });
  }
  return out;
}

export type CategoryScore = { avg: number; best: number; trained: number; total: number };

export function categoryScores(
  stats: Map<string, TechniqueStats>,
  index: TechniqueSummary[],
): Record<CategoryId, CategoryScore> {
  const out = {} as Record<CategoryId, CategoryScore>;
  for (const cat of CategoryIdSchema.options) {
    const inCat = index.filter((t) => t.category === cat);
    const bests = inCat.flatMap((t) => stats.get(t.id)?.best ?? []);
    out[cat] = {
      avg: bests.length ? Math.round(bests.reduce((a, b) => a + b, 0) / bests.length) : 0,
      best: bests.length ? Math.max(...bests) : 0,
      trained: bests.length,
      total: inCat.length,
    };
  }
  return out;
}

export function skillTier(best: number): "bronze" | "silver" | "gold" | "elite" | null {
  if (best <= 0) return null;
  if (best < 60) return "bronze";
  if (best < 75) return "silver";
  if (best < 90) return "gold";
  return "elite";
}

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

export function untrained(stats: Map<string, TechniqueStats>, index: TechniqueSummary[], n = 3): TechniqueSummary[] {
  return index.filter((t) => !stats.has(t.id)).slice(0, n);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function phaseScoresOf(r: AnalysisRecord): Record<string, number> {
  const raw = r.legacy
    ? isObj(r.result) && r.result.phaseScores
    : isObj(r.result) && isObj(r.result.result) && r.result.result.phaseScores;
  if (!isObj(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "number")) as Record<string, number>;
}

/** Average phase score per technique and phase over single (and legacy) records; only averages under 70, weakest first. */
export function weakPhases(records: AnalysisRecord[], n = 4): { techniqueId: string; phase: string; avg: number }[] {
  const sums = new Map<string, { techniqueId: string; phase: string; sum: number; count: number }>();
  for (const { record } of scored(records)) {
    if (modeKey(record) !== "single") continue;
    for (const [phase, v] of Object.entries(phaseScoresOf(record))) {
      const key = `${record.techniqueId}::${phase}`;
      const e = sums.get(key) ?? { techniqueId: record.techniqueId, phase, sum: 0, count: 0 };
      e.sum += v;
      e.count += 1;
      sums.set(key, e);
    }
  }
  return [...sums.values()]
    .map((e) => ({ techniqueId: e.techniqueId, phase: e.phase, avg: Math.round(e.sum / e.count) }))
    .filter((e) => e.avg < 70)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, n);
}
