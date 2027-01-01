import { expect, it } from "vitest";
import { trendSeries } from "@/lib/progress/trend";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistencyOk, okOutcome } from "../results/fixtures";

const rec = (day: number, techniqueId: string, overallScore: number, over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: `${techniqueId}-${day}`,
  userId: "local",
  schemaVersion: 1,
  mode: "single",
  techniqueId,
  level: "intermediate",
  result: okOutcome({ overallScore }),
  createdAt: new Date(Date.UTC(2026, 9, day)).toISOString(),
  ...over,
});

it("returns the scores of the last-trained technique, oldest first", () => {
  const t = trendSeries([rec(3, "power", 70), rec(1, "power", 60), rec(2, "low_shot", 50)]);
  expect(t?.techniqueId).toBe("power");
  expect(t?.points.map((p) => p.score)).toEqual([60, 70]);
});

it("skips a newer technique that has only one scored rep", () => {
  const t = trendSeries([rec(5, "roulette", 90), rec(3, "power", 70), rec(1, "power", 60)]);
  expect(t?.techniqueId).toBe("power");
});

it("never mixes several-rep sessions into the line", () => {
  const several = rec(4, "power", 0, { mode: "consistency", result: consistencyOk({ sessionScore: 99 }) });
  const t = trendSeries([several, rec(3, "power", 70), rec(1, "power", 60)]);
  expect(t?.points.map((p) => p.score)).toEqual([60, 70]);
});

it("keeps only the newest sessions when there are many", () => {
  const t = trendSeries(Array.from({ length: 20 }, (_, i) => rec(i + 1, "power", 50 + i)));
  expect(t?.points).toHaveLength(12);
  expect(t?.points.at(-1)?.score).toBe(69);
});

it("returns null without two comparable sessions", () => {
  expect(trendSeries([])).toBeNull();
  expect(trendSeries([rec(1, "power", 60), rec(2, "low_shot", 50)])).toBeNull();
});
