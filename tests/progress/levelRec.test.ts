import { describe, expect, it } from "vitest";
import { levelBanner, moveLevel, stayLevel } from "@/lib/progress/levelRec";
import type { AnalysisRecord, Profile } from "@/lib/store/types";
import { okOutcome, sequenceOk, shotOk } from "../results/fixtures";

let n = 0;
const rec = (score: number, techniqueId: string, createdAt: string): AnalysisRecord => ({
  id: `r${++n}`,
  userId: "local",
  schemaVersion: 1,
  mode: "single",
  techniqueId,
  level: "intermediate",
  result: okOutcome({ overallScore: score }),
  createdAt,
});
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();
const high = ["power", "power", "power", "roulette", "roulette", "roulette"].map((t, i) => rec(85, t, at(i + 1)));
const profile: Profile = {
  id: "profile",
  userId: "local",
  schemaVersion: 1,
  name: "Sam",
  foot: "right",
  level: "intermediate",
  units: "metric",
  proGender: "all",
};

describe("levelBanner", () => {
  it("is null without a profile", () => {
    expect(levelBanner(high, undefined)).toBeNull();
  });
  it("returns the recommendation when never dismissed", () => {
    expect(levelBanner(high, profile)).toMatchObject({ direction: "up", to: "advanced" });
  });
  it("is null with fewer than 5 scores", () => {
    expect(levelBanner(high.slice(0, 4), profile)).toBeNull();
  });
  it("stays hidden after a dismissal until a newer scored session", () => {
    const dismissed = { ...profile, levelRecDismissedAt: at(10) };
    expect(levelBanner(high, dismissed)).toBeNull();
    expect(levelBanner([...high, rec(85, "power", at(11))], dismissed)).toMatchObject({ to: "advanced" });
  });
  it("ignores a newer unscored session", () => {
    const dismissed = { ...profile, levelRecDismissedAt: at(10) };
    const unscored = { ...rec(0, "power", at(11)), result: { status: "error", message: "x" } };
    expect(levelBanner([...high, unscored], dismissed)).toBeNull();
  });
});

describe("moveLevel and stayLevel", () => {
  it("moves the level and appends a history entry", () => {
    const out = moveLevel(profile, "advanced", "2026-10-13T10:00:00.000Z");
    expect(out.level).toBe("advanced");
    expect(out.levelHistory).toEqual([
      { level: "advanced", at: "2026-10-13T10:00:00.000Z", note: "Moved from Intermediate" },
    ]);
    expect(out.levelRecDismissedAt).toBe("2026-10-13T10:00:00.000Z");
    expect(out).not.toHaveProperty("id");
    expect(out).not.toHaveProperty("userId");
  });
  it("keeps the newest 20 history entries, newest last", () => {
    const levelHistory = Array.from({ length: 20 }, (_, i) => ({ level: "beginner" as const, at: at(i + 1), note: `n${i}` }));
    const out = moveLevel({ ...profile, levelHistory }, "advanced", at(25));
    expect(out.levelHistory).toHaveLength(20);
    expect(out.levelHistory?.[0].note).toBe("n1");
    expect(out.levelHistory?.[19]).toMatchObject({ level: "advanced", at: at(25) });
  });
  it("stay records the dismissal time and keeps the level", () => {
    const out = stayLevel(profile, at(12));
    expect(out.level).toBe("intermediate");
    expect(out.levelRecDismissedAt).toBe(at(12));
  });
});

describe("sequence records and the level banner", () => {
  const seqs: AnalysisRecord[] = Array.from({ length: 6 }, (_, i) => ({
    ...rec(0, "sequence", at(20 + i)),
    mode: "sequence",
    result: sequenceOk({ overallScore: 95 }),
  }));
  it("do not create a recommendation", () => {
    expect(levelBanner(seqs, profile)).toBeNull();
  });
  it("do not change one or count as a newer scored session", () => {
    expect(levelBanner([...high, ...seqs], profile)).toEqual(levelBanner(high, profile));
    const dismissed = { ...profile, levelRecDismissedAt: at(10) };
    expect(levelBanner([...high, ...seqs], dismissed)).toBeNull();
  });
});

describe("shot records and the level banner", () => {
  const shots: AnalysisRecord[] = Array.from({ length: 6 }, (_, i) => ({
    ...rec(0, "shot", at(20 + i)),
    mode: "shot",
    result: shotOk(),
  }));
  it("do not create a recommendation", () => {
    expect(levelBanner(shots, profile)).toBeNull();
  });
  it("do not change one or count as a newer scored session", () => {
    expect(levelBanner([...high, ...shots], profile)).toEqual(levelBanner(high, profile));
    const dismissed = { ...profile, levelRecDismissedAt: at(10) };
    expect(levelBanner([...high, ...shots], dismissed)).toBeNull();
  });
});