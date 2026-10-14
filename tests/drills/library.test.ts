import { expect, it } from "vitest";
import { drills } from "@/content/drills";
import { completionStats, DIFFICULTIES, drillsForTechnique, filterDrills } from "@/lib/drills/library";

const at = (day: number, h = 9) => new Date(2026, 9, day, h).toISOString();
const today = new Date(2026, 9, 14, 12);

it("orders difficulties Beginner < Expert", () => {
  expect(DIFFICULTIES).toEqual(["Beginner", "Intermediate", "Advanced", "Expert"]);
});

it("filters by difficulty including Expert", () => {
  const expert = filterDrills(drills, { difficulty: "Expert" });
  expect(expert.length).toBeGreaterThan(0);
  expect(expert.every((d) => d.difficulty === "Expert")).toBe(true);
  expect(filterDrills(drills, {})).toHaveLength(drills.length);
});

it("filters by the category of the first technique", () => {
  const shooting = filterDrills(drills, { category: "shooting" });
  expect(shooting.length).toBeGreaterThan(0);
  expect(shooting.length).toBeLessThan(drills.length);
  const both = filterDrills(drills, { category: "shooting", difficulty: "Expert" });
  expect(both.every((d) => d.difficulty === "Expert")).toBe(true);
});

it("lists up to n drills for a technique", () => {
  const id = drills[0].techniqueIds[0];
  const got = drillsForTechnique(drills, id, 2);
  expect(got.length).toBeGreaterThan(0);
  expect(got.length).toBeLessThanOrEqual(2);
  expect(got.every((d) => d.techniqueIds.includes(id))).toBe(true);
});

it("computes completion stats keyed by drill id and ignores unknown ids", () => {
  const id = drills[0].id;
  const completions = [
    { drillId: id, completedAt: at(14) },
    { drillId: id, completedAt: at(13) },
    { drillId: "gone", completedAt: at(14) },
  ];
  expect(completionStats(completions, id, today)).toEqual({ count: 2, lastAt: at(14), doneToday: true });
  expect(completionStats(completions, drills[1].id, today)).toEqual({ count: 0, lastAt: undefined, doneToday: false });
  expect(completionStats([...completions].reverse(), id, today).count).toBe(2);
});

it("doneToday is false when the last completion was yesterday", () => {
  const c = [{ drillId: drills[0].id, completedAt: at(13) }];
  expect(completionStats(c, drills[0].id, today).doneToday).toBe(false);
});
