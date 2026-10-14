import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createStore, openDb } from "@/lib/store/store";
import type { Store } from "@/lib/store/store";

let n = 0;
let store: Store;

beforeEach(async () => {
  n += 1;
  store = createStore(await openDb(`test-${n}`));
});

const analysis = (techniqueId: string) => ({
  mode: "single" as const,
  techniqueId,
  level: "beginner" as const,
  result: { score: 1 },
});

const sleep = () => new Promise((r) => setTimeout(r, 3));

describe("analyses", () => {
  it("put fills id, userId, schemaVersion and createdAt", async () => {
    const r = await store.analyses.put(analysis("curl"));
    expect(r.id).toBeTruthy();
    expect(r.userId).toBe("local");
    expect(r.schemaVersion).toBe(1);
    expect(new Date(r.createdAt).toISOString()).toBe(r.createdAt);
    expect(await store.analyses.get(r.id)).toEqual(r);
  });

  it("lists newest first and filters by technique", async () => {
    const a = await store.analyses.put(analysis("curl"));
    await sleep();
    const b = await store.analyses.put(analysis("knuckle"));
    await sleep();
    const c = await store.analyses.put(analysis("curl"));
    expect((await store.analyses.list()).map((x) => x.id)).toEqual([c.id, b.id, a.id]);
    expect((await store.analyses.list({ techniqueId: "curl" })).map((x) => x.id)).toEqual([c.id, a.id]);
  });
});

describe("analyses.update", () => {
  it("merges the patch and keeps id, userId, schemaVersion and createdAt", async () => {
    const r = await store.analyses.put(analysis("curl"));
    const updated = await store.analyses.update(r.id, { result: { score: 2 } });
    expect(updated).toEqual({ ...r, result: { score: 2 } });
    expect(await store.analyses.get(r.id)).toEqual(updated);
    expect(updated?.userId).toBe("local");
    expect(updated?.schemaVersion).toBe(1);
  });

  it("cannot overwrite the base fields", async () => {
    const r = await store.analyses.put(analysis("curl"));
    const sneaky = { id: "other", userId: "someone", schemaVersion: 2, createdAt: "1999-01-01T00:00:00.000Z", level: "advanced" };
    const updated = await store.analyses.update(r.id, sneaky as never);
    expect(updated).toEqual({ ...r, level: "advanced" });
    expect(await store.analyses.get("other")).toBeUndefined();
  });

  it("returns undefined and writes nothing for a missing id", async () => {
    expect(await store.analyses.update("nope", { result: {} })).toBeUndefined();
    expect(await store.analyses.list()).toEqual([]);
  });
});

describe("profile", () => {
  it("round-trips", async () => {
    expect(await store.profile.get()).toBeUndefined();
    const saved = await store.profile.set({ name: "K", foot: "right", level: "advanced", units: "metric", proGender: "all" });
    expect(saved.id).toBe("profile");
    expect(await store.profile.get()).toEqual(saved);
  });
});

describe("drills", () => {
  it("records multiple completions", async () => {
    await store.drills.complete("d1");
    await store.drills.complete("d1");
    expect(await store.drills.list()).toHaveLength(2);
  });
});

describe("badges", () => {
  it("award is idempotent and keeps the first earnedAt", async () => {
    await store.badges.award("first");
    const first = (await store.badges.list())[0];
    await sleep();
    await store.badges.award("first");
    const all = await store.badges.list();
    expect(all).toHaveLength(1);
    expect(all[0].earnedAt).toBe(first.earnedAt);
  });
});

describe("crash log", () => {
  it("keeps the newest 200 entries, newest first", async () => {
    for (let i = 0; i < 205; i++) await store.crashLog.add("ctx", `m${i}`);
    const list = await store.crashLog.list();
    expect(list).toHaveLength(200);
    expect(list[0].message).toBe("m204");
    expect(list[199].message).toBe("m5");
  });
});

describe("analyses.remove", () => {
  const clip = () => store.videos.save(new Blob([new Uint8Array(4)]), { durationSec: 1 });

  it("deletes the record and its clip", async () => {
    const v = await clip();
    if (!v.ok) throw new Error("save failed");
    const r = await store.analyses.put({ ...analysis("curl"), videoId: v.id });
    await store.analyses.remove(r.id);
    expect(await store.analyses.get(r.id)).toBeUndefined();
    expect(await store.videos.get(v.id)).toBeUndefined();
  });

  it("keeps a clip another analysis still references", async () => {
    const v = await clip();
    if (!v.ok) throw new Error("save failed");
    const a = await store.analyses.put({ ...analysis("curl"), videoId: v.id });
    const b = await store.analyses.put({ ...analysis("curl"), videoId: v.id });
    await store.analyses.remove(a.id);
    expect(await store.analyses.get(a.id)).toBeUndefined();
    expect(await store.analyses.get(b.id)).toBeDefined();
    expect(await store.videos.get(v.id)).toBeDefined();
  });

  it("removes a record that has no clip, and ignores a missing id", async () => {
    const r = await store.analyses.put(analysis("curl"));
    await store.analyses.remove(r.id);
    expect(await store.analyses.get(r.id)).toBeUndefined();
    await expect(store.analyses.remove("nope")).resolves.toBeUndefined();
  });
});
