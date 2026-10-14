import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { techniqueIndex } from "@/content/client";
import { BADGES, awardNewBadges, deriveBadges } from "@/lib/progress/badges";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import { okOutcome, sequenceOk, shotOk } from "../results/fixtures";

let n = 0;
let store: Store;
beforeEach(async () => {
  store = createStore(await openDb(`badges-${n++}`));
});

const shooting = techniqueIndex.filter((t) => t.category === "shooting").map((t) => t.id);
const put = (techniqueId: string, score: number) =>
  store.analyses.put({
    mode: "single",
    techniqueId,
    level: "intermediate",
    result: okOutcome({ overallScore: score }),
  });

describe("badge catalogue", () => {
  it("has ten badges with sentence-case names and descriptions", () => {
    expect(BADGES).toHaveLength(10);
    expect(BADGES.find((b) => b.id === "finisher")).toEqual({
      id: "finisher",
      name: "Clinical finisher",
      description: "Gold on 3 shooting techniques",
    });
  });
});

describe("awardNewBadges", () => {
  it("awards finisher for three new-format shooting analyses at 76, then nothing new", async () => {
    for (const id of shooting.slice(0, 3)) await put(id, 76);
    expect(await awardNewBadges(store)).toEqual(["finisher"]);
    expect((await store.badges.list()).map((b) => b.badgeId)).toEqual(["finisher"]);
    await put(shooting[0], 80);
    expect(await awardNewBadges(store)).toEqual([]);
  });

  it("keeps a badge after its sessions are deleted", async () => {
    const recs = [];
    for (const id of shooting.slice(0, 3)) recs.push(await put(id, 76));
    await awardNewBadges(store);
    for (const r of recs) await store.db.delete("analyses", r.id);
    expect(await awardNewBadges(store)).toEqual([]);
    expect((await store.badges.list()).map((b) => b.badgeId)).toEqual(["finisher"]);
  });

  it("awards nothing for an empty history", async () => {
    expect(await awardNewBadges(store)).toEqual([]);
  });
});

describe("sequence records and badges", () => {
  it("do not count as sessions or training", () => {
    const seqs = Array.from({ length: 25 }, (_, i) => ({
      id: `seq${i}`,
      userId: "local",
      schemaVersion: 1,
      mode: "sequence",
      techniqueId: "sequence",
      level: "intermediate",
      result: sequenceOk({ overallScore: 95 }),
      createdAt: new Date(2026, 9, 1 + (i % 20)).toISOString(),
    })) as AnalysisRecord[];
    expect(deriveBadges(seqs)).toEqual([]);
  });
});

describe("shot records and badges", () => {
  it("do not count as sessions or training", () => {
    const shots = Array.from({ length: 25 }, (_, i) => ({
      id: `shot${i}`,
      userId: "local",
      schemaVersion: 1,
      mode: "shot",
      techniqueId: "shot",
      level: "intermediate",
      result: shotOk(),
      createdAt: new Date(2026, 9, 1 + (i % 20)).toISOString(),
    })) as AnalysisRecord[];
    expect(deriveBadges(shots)).toEqual([]);
  });
});