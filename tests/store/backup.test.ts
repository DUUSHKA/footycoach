import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import legacyFixture from "../fixtures/legacy-export.json";
import { exportAll, importAll, isLegacyDump, writeRecords } from "@/lib/store/backup";
import { importLegacy } from "@/lib/store/legacy";
import { deriveBadges } from "@/lib/store/badges";
import { createStore, openDb } from "@/lib/store/store";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";

let n = 0;
const fresh = async () => createStore(await openDb(`backup-${(n += 1)}`));
let store: Store;
beforeEach(async () => {
  store = await fresh();
});

const dump = legacyFixture as Record<string, string>;
const NOT_BACKUP = { ok: false, message: "That file isn't a FootyCoach backup." };
const profileIn = {
  name: "Kon",
  foot: "left" as const,
  level: "advanced" as const,
  units: "metric" as const,
  proGender: "all" as const,
};

async function seed(s: Store) {
  await s.profile.set(profileIn);
  await s.analyses.put({ mode: "single", techniqueId: "power", level: "advanced", result: { score: 80 } });
  await s.analyses.put({ mode: "shot", techniqueId: "shot", level: "advanced", result: { q: 1 } });
  await s.drills.complete("inside-foot-finesse-circuit");
  await s.badges.award("finisher");
}

const analysis = (techniqueId: string, score: number): AnalysisRecord => ({
  legacy: true,
  id: techniqueId + score,
  userId: "local",
  schemaVersion: 1,
  mode: "single",
  techniqueId,
  level: "beginner",
  result: { score },
  createdAt: "2026-01-01T00:00:00.000Z",
});

describe("backup", () => {
  it("export then import into an empty database reproduces every record", async () => {
    await seed(store);
    const file = await exportAll(store);
    const other = await fresh();
    const res = await importAll(other, JSON.parse(JSON.stringify(file)));
    expect(res).toEqual({ ok: true, added: { analyses: 2, drills: 1, badges: 1, profile: true } });
    const again = await exportAll(other);
    expect(again.analyses).toEqual(file.analyses);
    expect(again.drills).toEqual(file.drills);
    expect(again.badges).toEqual(file.badges);
    expect(again.profile).toEqual(file.profile);
  });

  it("importing the same file twice adds zero the second time", async () => {
    await seed(store);
    const file = JSON.parse(JSON.stringify(await exportAll(store)));
    const other = await fresh();
    await importAll(other, file);
    expect(await importAll(other, file)).toEqual({
      ok: true,
      added: { analyses: 0, drills: 0, badges: 0, profile: false },
    });
  });

  it("does not overwrite an existing profile", async () => {
    await seed(store);
    const file = JSON.parse(JSON.stringify(await exportAll(store)));
    const other = await fresh();
    await other.profile.set({ ...profileIn, name: "Keep me" });
    const res = await importAll(other, file);
    expect(res.ok && res.added.profile).toBe(false);
    expect((await other.profile.get())?.name).toBe("Keep me");
  });

  it("rejects a newer formatVersion and writes nothing", async () => {
    await seed(store);
    const file = { ...(await exportAll(store)), formatVersion: 2 };
    const other = await fresh();
    expect(await importAll(other, file)).toEqual({
      ok: false,
      message: "This backup is from a newer version of FootyCoach.",
    });
    expect(await other.analyses.list()).toHaveLength(0);
  });

  it("rejects one malformed analysis and writes nothing", async () => {
    await seed(store);
    const file = JSON.parse(JSON.stringify(await exportAll(store)));
    file.analyses.splice(1, 0, { id: "bad", mode: "nonsense" });
    const other = await fresh();
    expect(await importAll(other, file)).toEqual(NOT_BACKUP);
    expect(await other.analyses.list()).toHaveLength(0);
    expect(await other.drills.list()).toHaveLength(0);
    expect(await other.profile.get()).toBeUndefined();
  });

  it("rolls back every write when one put fails mid-transaction", async () => {
    await seed(store);
    const file = await exportAll(store);
    expect(file.analyses.length).toBeGreaterThan(0);
    const other = await fresh();
    // A function can't be cloned into IndexedDB, so this drill's put throws after the analyses went in.
    const broken = { ...file, drills: [{ ...file.drills[0], extra: () => 1 } as unknown as (typeof file.drills)[0]] };
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await writeRecords(other, broken)).toEqual({ ok: false, message: "Couldn't import the file." });
    expect(errors).toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await other.analyses.list()).toHaveLength(0);
    expect(await other.drills.list()).toHaveLength(0);
    expect(await other.profile.get()).toBeUndefined();
  });

  it("round-trips the profile's level history and dismissal time", async () => {
    const levelHistory = [{ level: "advanced" as const, at: "2026-10-13T10:00:00.000Z", note: "Moved from Intermediate" }];
    await store.profile.set({ ...profileIn, levelHistory, levelRecDismissedAt: "2026-10-13T10:00:00.000Z" });
    const file = JSON.parse(JSON.stringify(await exportAll(store)));
    expect(file.profile.levelHistory).toEqual(levelHistory);
    const other = await fresh();
    expect((await importAll(other, file)).ok).toBe(true);
    const got = await other.profile.get();
    expect(got?.levelHistory).toEqual(levelHistory);
    expect(got?.levelRecDismissedAt).toBe("2026-10-13T10:00:00.000Z");
  });

  it("imports an old backup whose profile has no level history fields", async () => {
    const old = {
      app: "footycoach",
      formatVersion: 1,
      exportedAt: "2026-10-01T00:00:00.000Z",
      profile: { id: "profile", userId: "local", schemaVersion: 1, ...profileIn },
      analyses: [],
      drills: [],
      badges: [],
    };
    const res = await importAll(store, old);
    expect(res.ok && res.added.profile).toBe(true);
    const got = await store.profile.get();
    expect(got?.name).toBe("Kon");
    expect(got?.levelHistory).toBeUndefined();
  });

  it("rejects non-backup input without throwing", async () => {
    for (const bad of [null, "x", 5, {}, { app: "other" }]) {
      expect(await importAll(store, bad)).toEqual(NOT_BACKUP);
    }
  });

  it("isLegacyDump is true for the fixture and false for an ExportFile", async () => {
    expect(isLegacyDump(legacyFixture)).toBe(true);
    expect(isLegacyDump(await exportAll(store))).toBe(false);
    expect(isLegacyDump(null)).toBe(false);
    expect(isLegacyDump({})).toBe(false);
  });
});

describe("deriveBadges", () => {
  it("returns nothing for an empty history", () => {
    expect(deriveBadges([])).toEqual([]);
  });

  it("awards finisher for three shooting techniques at 75+", () => {
    const list = [analysis("power", 80), analysis("chip", 75), analysis("volley", 90), analysis("power", 40)];
    expect(deriveBadges(list)).toContain("finisher");
    expect(deriveBadges(list)).toContain("sniper");
  });

  it("ignores shot analyses and applies the other rules", () => {
    const shots = Array.from({ length: 25 }, () => ({ ...analysis("shot", 99), mode: "shot" as const, legacy: undefined }));
    expect(deriveBadges(shots)).toEqual([]);
    const sessions = Array.from({ length: 20 }, (_, i) => analysis("power", 10 + i));
    expect(deriveBadges(sessions)).toEqual(["dedicated"]);
    expect(deriveBadges([analysis("elastico", 75), analysis("roulette", 76)])).toEqual(["dribbler"]);
    expect(deriveBadges([analysis("kill_ball", 80), analysis("trap_turn", 80)])).toEqual(["silk"]);
  });
});

describe("importLegacy", () => {
  it("maps the fixture", async () => {
    const res = await importLegacy(store, dump);
    expect(res).toEqual({ ok: true, added: { analyses: 8, drills: 2, badges: 2, profile: true, skipped: 1 } });
    const all = await store.analyses.list();
    expect(all.every((a) => a.legacy === true)).toBe(true);
    expect(all.filter((a) => a.mode === "single")).toHaveLength(6);
    expect((await store.profile.get())?.level).toBe("semi_pro");
    expect(all.find((a) => a.id === "legacy:power:Jan 3:82:0")?.level).toBe("semi_pro");
    expect((await store.badges.list()).map((b) => b.badgeId).sort()).toEqual(["dribbler", "finisher"]);
  });

  it("turns a shot entry into a shot analysis", async () => {
    await importLegacy(store, dump);
    const shot = await store.analyses.get("legacy-shot:shot_2");
    expect(shot).toMatchObject({
      mode: "shot",
      techniqueId: "shot",
      legacy: true,
      createdAt: "2026-03-22T15:00:00.000Z",
    });
    expect((shot?.result as { id: string }).id).toBe("shot_2");
  });

  it("maps drill legacy keys and skips unknown ones", async () => {
    await importLegacy(store, dump);
    const drills = await store.drills.list();
    expect(drills.map((d) => d.drillId)).toContain("inside-foot-finesse-circuit");
    expect(drills).toHaveLength(2);
    expect(drills.find((d) => d.id === "legacy-drill:shooting:0")?.completedAt).toBe(
      new Date(1773000000000).toISOString(),
    );
  });

  it("converts imperial profile units to metric values", async () => {
    await importLegacy(store, dump);
    const p = await store.profile.get();
    expect(p).toMatchObject({ name: "Sam", age: 24, foot: "left", position: "Striker", units: "imperial", proGender: "all" });
    expect(p?.heightCm).toBe(182.9);
    expect(p?.weightKg).toBeCloseTo(81.6, 1);
  });

  it("treats metric heightFt as cm and does not overwrite an existing profile", async () => {
    await store.profile.set(profileIn);
    const res = await importLegacy(store, dump);
    expect(res.ok && res.added.profile).toBe(false);
    const other = await fresh();
    const metric = {
      ...dump,
      footycoach_profile_v1: JSON.stringify({
        name: "M", age: "x", heightFt: "180", heightIn: "", weight: "70",
        foot: "BOTH", level: "weird", position: "", units: "metric",
      }),
    };
    await importLegacy(other, metric);
    expect(await other.profile.get()).toMatchObject({ heightCm: 180, weightKg: 70, foot: "both", level: "intermediate", units: "metric" });
    expect((await other.profile.get())?.age).toBeUndefined();
  });

  it("is idempotent", async () => {
    await importLegacy(store, dump);
    const res = await importLegacy(store, dump);
    expect(res).toEqual({ ok: true, added: { analyses: 0, drills: 0, badges: 0, profile: false, skipped: 1 } });
    expect(await store.analyses.list()).toHaveLength(8);
  });

  it("writes nothing when a key holds malformed JSON", async () => {
    const res = await importLegacy(store, { ...dump, footycoach_shots_v1: "{oops" });
    expect(res).toEqual(NOT_BACKUP);
    expect(await store.analyses.list()).toHaveLength(0);
    expect(await store.drills.list()).toHaveLength(0);
    expect(await store.profile.get()).toBeUndefined();
  });
});
