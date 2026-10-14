import { describe, expect, it } from "vitest";
import { techniqueIndex } from "@/content/client";
import { drills } from "@/content/drills";
import { drillCategory } from "@/lib/drills/library";
import { REST_TEXT, weekStart, weeklyPlan } from "@/lib/drills/plan";
import type { AnalysisRecord } from "@/lib/store/types";
import { okOutcome, sequenceOk, shotOk } from "../results/fixtures";

const WEEK = new Date(2026, 9, 12); // Monday 12 Oct 2026
let n = 0;
const rec = (techniqueId: string, score: number, createdAt: Date): AnalysisRecord => ({
  id: `r${n++}`,
  userId: "local",
  schemaVersion: 1,
  mode: "single",
  techniqueId,
  level: "intermediate",
  result: okOutcome({ overallScore: score }),
  createdAt: createdAt.toISOString(),
});
const before = new Date(2026, 9, 5, 10);
const [a, b, c] = techniqueIndex.slice(0, 3).map((t) => t.id);
const history = [rec(a, 80, before), rec(b, 40, before), rec(c, 60, before)];

describe("weekStart", () => {
  it("returns the local Monday 00:00", () => {
    for (const d of [new Date(2026, 9, 12, 8), new Date(2026, 9, 14, 15), new Date(2026, 9, 18, 23, 59)]) {
      expect(weekStart(d).getTime()).toBe(WEEK.getTime());
    }
    expect(weekStart(new Date(2026, 9, 19)).getDate()).toBe(19);
  });
});

describe("weeklyPlan", () => {
  it("is deterministic", () => {
    expect(weeklyPlan(history, drills, techniqueIndex, WEEK)).toEqual(weeklyPlan(history, drills, techniqueIndex, WEEK));
  });

  it("covers Monday to Sunday with local dates and a rest Sunday", () => {
    const plan = weeklyPlan(history, drills, techniqueIndex, WEEK);
    expect(plan.map((d) => d.weekday)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(plan[0].date).toBe("2026-10-12");
    expect(plan[6].date).toBe("2026-10-18");
    expect(plan[6]).toMatchObject({ rest: true, drills: [] });
    expect(plan[6].techniqueId).toBeUndefined();
    expect(plan.slice(0, 6).every((d) => !d.rest)).toBe(true);
    expect(REST_TEXT).toBe("Rest and recovery — let your body adapt.");
  });

  it("starts with the weakest trained technique, then cycles", () => {
    const plan = weeklyPlan(history, drills, techniqueIndex, WEEK);
    expect(plan.slice(0, 3).map((d) => d.techniqueId)).toEqual([b, c, a]);
  });

  it("gives up to two drills for the technique plus one general drill from its category", () => {
    for (const day of weeklyPlan(history, drills, techniqueIndex, WEEK).slice(0, 6)) {
      const t = techniqueIndex.find((x) => x.id === day.techniqueId)!;
      const own = day.drills.filter((d) => d.techniqueIds.includes(t.id));
      const general = day.drills.filter((d) => !d.techniqueIds.includes(t.id));
      expect(own.length).toBeLessThanOrEqual(2);
      expect(general.length).toBeLessThanOrEqual(1);
      expect(general.every((d) => drillCategory(d) === t.category)).toBe(true);
    }
  });

  it("ignores sessions created during or after the week, but a new week sees them", () => {
    const d = techniqueIndex[3].id;
    const mid = rec(d, 5, new Date(2026, 9, 14, 9));
    expect(weeklyPlan([...history, mid], drills, techniqueIndex, WEEK)).toEqual(
      weeklyPlan(history, drills, techniqueIndex, WEEK),
    );
    const next = new Date(2026, 9, 19);
    const withMid = weeklyPlan([...history, mid], drills, techniqueIndex, next);
    expect(withMid[0].techniqueId).toBe(d);
    expect(withMid).not.toEqual(weeklyPlan(history, drills, techniqueIndex, next));
  });

  it("appends untrained techniques after the trained ones", () => {
    const plan = weeklyPlan(history, drills, techniqueIndex, WEEK);
    const trained = new Set([a, b, c]);
    expect(trained.has(plan[3].techniqueId!)).toBe(false);
  });

  it("prefers level-appropriate untrained techniques", () => {
    const pro = weeklyPlan(history, drills, techniqueIndex, WEEK, { level: "elite" });
    const t = techniqueIndex.find((x) => x.id === pro[3].techniqueId)!;
    expect(["Advanced", "Expert"]).toContain(t.difficulty);
  });

  it("falls back to three level-appropriate techniques from different categories", () => {
    const plan = weeklyPlan([], drills, techniqueIndex, WEEK);
    const ids = plan.slice(0, 3).map((d) => d.techniqueId!);
    const techs = ids.map((id) => techniqueIndex.find((t) => t.id === id)!);
    expect(new Set(techs.map((t) => t.category)).size).toBe(3);
    expect(techs.every((t) => t.difficulty === "Intermediate")).toBe(true);
    expect(plan.slice(3, 6).map((d) => d.techniqueId)).toEqual(ids);
  });
});

describe("weeklyPlan with sequence records", () => {
  it("ignores them", () => {
    const seqs = [techniqueIndex[3].id, "sequence"].map((techniqueId, i) => ({
      ...rec(techniqueId, 95, before),
      id: `seq${i}`,
      mode: "sequence" as const,
      result: sequenceOk({ overallScore: 95 }),
    }));
    expect(weeklyPlan([...history, ...seqs], drills, techniqueIndex, WEEK)).toEqual(
      weeklyPlan(history, drills, techniqueIndex, WEEK),
    );
    expect(weeklyPlan(seqs, drills, techniqueIndex, WEEK)).toEqual(weeklyPlan([], drills, techniqueIndex, WEEK));
  });
});

describe("weeklyPlan with shot records", () => {
  it("ignores them", () => {
    const shots = [techniqueIndex[3].id, "shot"].map((techniqueId, i) => ({
      ...rec(techniqueId, 95, before),
      id: `shot${i}`,
      mode: "shot" as const,
      result: shotOk(),
    }));
    expect(weeklyPlan([...history, ...shots], drills, techniqueIndex, WEEK)).toEqual(
      weeklyPlan(history, drills, techniqueIndex, WEEK),
    );
    expect(weeklyPlan(shots, drills, techniqueIndex, WEEK)).toEqual(weeklyPlan([], drills, techniqueIndex, WEEK));
  });
});