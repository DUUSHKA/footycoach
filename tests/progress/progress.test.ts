import { describe, expect, it } from "vitest";
import { techniqueIndex } from "@/content/client";
import type { Level } from "@/content/schema";
import { levelProgress, recentScores, recommendLevel, techniqueLevel } from "@/lib/progress/level";
import { weakest } from "@/lib/progress/gaps";
import { previousScored, scoreOf, scored } from "@/lib/progress/score";
import { categoryScores, skillTier, techniqueStats, untrained, weakPhases } from "@/lib/progress/stats";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistency, okOutcome, refilmOutcome, sequenceOk, shotOk, single } from "../results/fixtures";

let n = 0;
const rec = (over: Partial<AnalysisRecord> & { at?: number }): AnalysisRecord => {
  const { at = ++n, ...rest } = over;
  return {
    id: `r${n}-${at}`,
    userId: "local",
    schemaVersion: 1,
    mode: "single",
    techniqueId: "power",
    level: "intermediate",
    result: okOutcome(),
    createdAt: new Date(Date.UTC(2026, 0, 1) + at * 60_000).toISOString(),
    ...rest,
  };
};
const single_ = (score: number, over: Partial<AnalysisRecord> & { at?: number } = {}) =>
  rec({ result: okOutcome({ overallScore: score }), ...over });
const cons = (sessionScore: number, over: Partial<AnalysisRecord> & { at?: number } = {}) =>
  rec({ mode: "consistency", result: { status: "ok", result: { ...consistency(), sessionScore } }, ...over });
const legacy = (score: number, over: Partial<AnalysisRecord> & { at?: number } = {}) =>
  rec({ legacy: true, result: { score, phaseScores: { Run: 50 } }, ...over });

describe("scoreOf", () => {
  it("reads each record kind", () => {
    expect(scoreOf(single_(72))).toBe(72);
    expect(scoreOf(cons(81))).toBe(81);
    expect(scoreOf(legacy(64))).toBe(64);
    expect(scoreOf(rec({ result: refilmOutcome() }))).toBe(72);
  });
  it("returns null when there is no usable score", () => {
    const repless = { status: "refilm", reason: "r", filmingTips: [], result: { sessionScore: 0, reps: [] } };
    expect(scoreOf(rec({ mode: "consistency", result: repless }))).toBeNull();
    expect(scoreOf(rec({ result: { status: "wrongTechnique", detected: "x", reason: "y", confidence: 1 } }))).toBeNull();
    expect(scoreOf(rec({ result: { status: "error", message: "x" } }))).toBeNull();
    expect(scoreOf(rec({ result: { status: "refilm", reason: "r", filmingTips: [], result: single({ overallScore: 0 }) } }))).toBeNull();
    expect(scoreOf(rec({ result: null }))).toBeNull();
    expect(scoreOf(rec({ mode: "shot", result: okOutcome() }))).toBeNull();
  });
  it("scored sorts newest first and drops unscorable", () => {
    const a = single_(50, { at: 1 });
    const b = single_(60, { at: 3 });
    const c = rec({ at: 2, result: { status: "error", message: "x" } });
    expect(scored([a, c, b]).map((s) => s.score)).toEqual([60, 50]);
  });
});

describe("techniqueStats", () => {
  it("computes best, latest, avg, count", () => {
    const s = techniqueStats([single_(50, { at: 1 }), single_(90, { at: 2 }), single_(70, { at: 3 })]).get("power")!;
    expect(s).toMatchObject({ best: 90, latest: 70, avg: 70, count: 3, trend: -20 });
  });
  it("trend skips a consistency record between two single ones", () => {
    const s = techniqueStats([single_(60, { at: 1 }), cons(95, { at: 2 }), single_(70, { at: 3 })]).get("power")!;
    expect(s.trend).toBe(10);
    expect(s.latest).toBe(70);
  });
  it("trend is null with no previous of the same mode; legacy counts as single", () => {
    expect(techniqueStats([cons(90, { at: 1 }), single_(70, { at: 2 })]).get("power")!.trend).toBeNull();
    expect(techniqueStats([legacy(60, { at: 1 }), single_(70, { at: 2 })]).get("power")!.trend).toBe(10);
  });
});

describe("categoryScores", () => {
  it("averages bests of trained techniques only", () => {
    const shooting = techniqueIndex.filter((t) => t.category === "shooting");
    const stats = techniqueStats([
      single_(80, { techniqueId: shooting[0].id }),
      single_(60, { techniqueId: shooting[1].id }),
    ]);
    const c = categoryScores(stats, techniqueIndex);
    expect(c.shooting).toEqual({ avg: 70, best: 80, trained: 2, total: shooting.length });
    expect(c.dribbling).toMatchObject({ avg: 0, best: 0, trained: 0 });
    expect(Object.keys(c)).toHaveLength(8);
  });
});

describe("skillTier", () => {
  it("has the boundaries", () => {
    expect([0, 1, 59, 60, 74, 75, 89, 90, 100].map(skillTier)).toEqual([
      null, "bronze", "bronze", "silver", "silver", "gold", "gold", "elite", "elite",
    ]);
  });
});

describe("recentScores / recommendLevel", () => {
  it("uses createdAt, not input order, and keeps 3 per technique", () => {
    const rs = [
      single_(10, { at: 1 }), single_(20, { at: 2 }), single_(30, { at: 3 }), single_(40, { at: 4 }),
    ];
    expect(recentScores([...rs].reverse())).toEqual([40, 30, 20]);
    expect(recentScores(rs)).toEqual([40, 30, 20]);
  });
  it("keeps the newest 15 across techniques", () => {
    const ids = techniqueIndex.slice(0, 6).map((t) => t.id);
    const rs = ids.flatMap((id, i) => [1, 2, 3].map((k) => single_(50, { techniqueId: id, at: i * 10 + k })));
    expect(recentScores(rs)).toHaveLength(15);
  });
  const run = (scores: number[], level: Level) => recommendLevel(scores.map((s, i) => single_(s, { at: i + 1, techniqueId: techniqueIndex[i % 5].id })), level);
  it("recommends up at avg 76 with 60% at 78+", () => {
    expect(run([78, 78, 78, 70, 76], "intermediate")).toEqual({ direction: "up", to: "advanced", avg: 76, n: 5 });
  });
  it("is null with 4 scores or when the share is short", () => {
    expect(run([90, 90, 90, 90], "intermediate")).toBeNull();
    expect(run([100, 100, 70, 70, 70], "intermediate")).toBeNull();
  });
  it("never goes above elite or below beginner", () => {
    expect(run([90, 90, 90, 90, 90], "elite")).toBeNull();
    expect(run([20, 20, 20, 20, 20], "beginner")).toBeNull();
    expect(run([20, 20, 20, 20, 20], "advanced")).toMatchObject({ direction: "down", to: "intermediate" });
  });
});

describe("levelProgress", () => {
  it("needs 3 scores and uses the old formulas", () => {
    expect(levelProgress([single_(80), single_(80)])).toBeNull();
    const rs = [78, 60, 60].map((s, i) => single_(s, { at: i + 1 }));
    // avg 66 -> 88; 1/3 high -> 56; overall 72
    expect(levelProgress(rs)).toEqual({ avgProgress: 88, pctProgress: 56, overall: 72 });
  });
});

describe("techniqueLevel", () => {
  const lvl = (...s: number[]) => techniqueLevel(s.map((x, i) => single_(x, { at: i + 1 })), "power");
  it("needs 2 scores", () => {
    expect(lvl(90)).toBeNull();
  });
  it("maps boundaries", () => {
    expect([lvl(44, 44), lvl(45, 45), lvl(55, 55), lvl(65, 65), lvl(75, 75), lvl(85, 85)]).toEqual([
      "beginner", "intermediate", "advanced", "semi_pro", "professional", "elite",
    ]);
  });
  it("uses only the last 5", () => {
    expect(lvl(10, 10, 90, 90, 90, 90, 90)).toBe("elite");
  });
});

describe("gaps", () => {
  it("weakest returns lowest bests with up to 2 library drills", () => {
    const stats = techniqueStats([single_(90, { techniqueId: "low_shot" }), single_(40, { techniqueId: "power" }), single_(55, { techniqueId: "driven_curl" })]);
    const w = weakest(stats, techniqueIndex, 2);
    expect(w.map((x) => x.techniqueId)).toEqual(["power", "driven_curl"]);
    expect(w[0].drills.length).toBeGreaterThan(0);
    expect(w[0].drills.length).toBeLessThanOrEqual(2);
    expect(w[0].drills.every((d) => d.techniqueIds.includes("power"))).toBe(true);
  });
  it("untrained lists the first techniques without sessions in index order", () => {
    const stats = techniqueStats([single_(50, { techniqueId: techniqueIndex[0].id })]);
    expect(untrained(stats, techniqueIndex).map((t) => t.id)).toEqual(techniqueIndex.slice(1, 4).map((t) => t.id));
  });
  it("weakPhases averages per technique and phase, keeps under 70, ignores consistency", () => {
    const r1 = single_(70, { at: 1, result: okOutcome({ phaseScores: { Plant: 60, Run: 90 } }) });
    const r2 = single_(70, { at: 2, result: okOutcome({ phaseScores: { Plant: 40, Run: 80 } }) });
    const l = legacy(50, { at: 3 });
    const c = cons(70, { at: 4 });
    // Plant (60+40)/2 = 50; Run (90+80+50)/3 = 73 is not weak; the consistency record adds nothing.
    expect(weakPhases([r1, r2, l, c])).toEqual([{ techniqueId: "power", phase: "Plant", avg: 50 }]);
    expect(weakPhases([c])).toEqual([]);
  });
});

describe("previousScored", () => {
  it("returns the newest older scored record of the same technique and mode, skipping unscored ones", () => {
    const old = single_(60, { at: 1 });
    const unscored = rec({ at: 2, result: { status: "error", message: "x" } });
    const otherMode = cons(90, { at: 3 });
    const otherTech = single_(99, { at: 3, techniqueId: "curl" });
    const me = single_(80, { at: 4 });
    const found = previousScored([old, unscored, otherMode, otherTech, me], me);
    expect(found?.record.id).toBe(old.id);
    expect(found?.score).toBe(60);
  });
  it("ignores records at or after the given one and repless consistency sessions", () => {
    const base = cons(70, { at: 1 });
    const repless = rec({ at: 2, mode: "consistency", result: { status: "refilm", reason: "r", filmingTips: [], result: { sessionScore: 0, reps: [] } } });
    const later = cons(50, { at: 5 });
    const me = cons(80, { at: 4 });
    expect(previousScored([base, repless, later, me], me)?.record.id).toBe(base.id);
    expect(previousScored([later], me)).toBeUndefined();
  });
  it("treats legacy records as single", () => {
    const old = legacy(40, { at: 1 });
    const me = single_(80, { at: 2 });
    expect(previousScored([old], me)?.score).toBe(40);
  });
  it("is the rule behind the technique trend", () => {
    const a = single_(50, { at: 1 });
    const b = rec({ at: 2, result: { status: "error", message: "x" } });
    const c = single_(70, { at: 3 });
    expect(techniqueStats([a, b, c]).get("power")?.trend).toBe(20);
  });
});

describe("sequence records stay out of per-technique features", () => {
  const seqs = [
    rec({ mode: "sequence", techniqueId: "sequence", result: sequenceOk({ overallScore: 95 }), at: 50 }),
    // Defensive: even a sequence record that carries a catalogue id must not count.
    rec({ mode: "sequence", techniqueId: "power", result: sequenceOk({ overallScore: 95 }), at: 51 }),
  ];
  const base = [single_(60, { at: 1 }), single_(70, { at: 2 }), single_(80, { at: 3 }), cons(55, { at: 4 })];

  it("scoreOf is null and scored drops them", () => {
    for (const s of seqs) expect(scoreOf(s)).toBeNull();
    expect(scored([...base, ...seqs])).toEqual(scored(base));
  });
  it("techniqueStats, recentScores, recommendLevel and levelProgress are unchanged", () => {
    expect(techniqueStats([...base, ...seqs])).toEqual(techniqueStats(base));
    expect(techniqueStats([...base, ...seqs]).has("sequence")).toBe(false);
    expect(recentScores([...base, ...seqs])).toEqual(recentScores(base));
    expect(recommendLevel([...base, ...seqs], "intermediate")).toEqual(recommendLevel(base, "intermediate"));
    expect(levelProgress([...base, ...seqs])).toEqual(levelProgress(base));
    expect(techniqueLevel([...base, ...seqs], "power")).toEqual(techniqueLevel(base, "power"));
  });
  it("weakest, untrained and categoryScores are unchanged", () => {
    const a = techniqueStats([...base, ...seqs]);
    const b = techniqueStats(base);
    expect(weakest(a, techniqueIndex, 5)).toEqual(weakest(b, techniqueIndex, 5));
    expect(untrained(a, techniqueIndex, 50)).toEqual(untrained(b, techniqueIndex, 50));
    expect(categoryScores(a, techniqueIndex)).toEqual(categoryScores(b, techniqueIndex));
  });
  it("weakPhases is unchanged", () => {
    const withPhases = [single_(50, { at: 1, result: okOutcome({ overallScore: 50, phaseScores: { "Run-up": 40 } }) })];
    expect(weakPhases([...withPhases, ...seqs])).toEqual(weakPhases(withPhases));
  });
  it("previousScored for a single record skips them", () => {
    const latest = single_(90, { at: 100 });
    expect(previousScored([...base, ...seqs], latest)?.score).toBe(80);
    expect(previousScored(seqs, latest)).toBeUndefined();
  });
});

describe("shot records stay out of per-technique features", () => {
  const shots = [
    rec({ mode: "shot", techniqueId: "shot", result: shotOk(), at: 50 }),
    // Defensive: even a shot record that carries a catalogue id must not count.
    rec({ mode: "shot", techniqueId: "power", result: shotOk(), at: 51 }),
  ];
  const base = [single_(60, { at: 1 }), single_(70, { at: 2 }), single_(80, { at: 3 }), cons(55, { at: 4 })];

  it("scoreOf is null and scored drops them", () => {
    for (const s of shots) expect(scoreOf(s)).toBeNull();
    expect(scored([...base, ...shots])).toEqual(scored(base));
  });
  it("techniqueStats, recentScores, recommendLevel and levelProgress are unchanged", () => {
    expect(techniqueStats([...base, ...shots])).toEqual(techniqueStats(base));
    expect(techniqueStats([...base, ...shots]).has("shot")).toBe(false);
    expect(recentScores([...base, ...shots])).toEqual(recentScores(base));
    expect(recommendLevel([...base, ...shots], "intermediate")).toEqual(recommendLevel(base, "intermediate"));
    expect(levelProgress([...base, ...shots])).toEqual(levelProgress(base));
    expect(techniqueLevel([...base, ...shots], "power")).toEqual(techniqueLevel(base, "power"));
  });
  it("weakest, untrained and categoryScores are unchanged", () => {
    const a = techniqueStats([...base, ...shots]);
    const b = techniqueStats(base);
    expect(weakest(a, techniqueIndex, 5)).toEqual(weakest(b, techniqueIndex, 5));
    expect(untrained(a, techniqueIndex, 50)).toEqual(untrained(b, techniqueIndex, 50));
    expect(categoryScores(a, techniqueIndex)).toEqual(categoryScores(b, techniqueIndex));
  });
  it("weakPhases is unchanged", () => {
    const withPhases = [single_(50, { at: 1, result: okOutcome({ overallScore: 50, phaseScores: { "Run-up": 40 } }) })];
    expect(weakPhases([...withPhases, ...shots])).toEqual(weakPhases(withPhases));
  });
  it("previousScored for a single record skips them", () => {
    const latest = single_(90, { at: 100 });
    expect(previousScored([...base, ...shots], latest)?.score).toBe(80);
    expect(previousScored(shots, latest)).toBeUndefined();
  });
});