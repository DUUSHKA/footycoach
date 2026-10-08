import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStore, openDb } from "@/lib/store/store";
import type { FootyDb } from "@/lib/store/store";
import { createVideos, requestPersistence, VIDEO_CAP_BYTES } from "@/lib/store/videos";

let n = 0;
let db: FootyDb;

beforeEach(async () => {
  n += 1;
  db = await openDb(`videos-test-${n}`);
});

const clip = (size = 100) => new Blob([new Uint8Array(size)], { type: "video/mp4" });
const quotaError = () => new DOMException("full", "QuotaExceededError");

async function saveId(v: ReturnType<typeof createVideos>) {
  const r = await v.save(clip(), { durationSec: 5 });
  if (!r.ok) throw new Error("expected ok");
  return r.id;
}

describe("videos", () => {
  it("exposes a 1 GB cap", () => {
    expect(VIDEO_CAP_BYTES).toBe(1_000_000_000);
  });

  it("saves, reads back and reports usage", async () => {
    const v = createVideos(db);
    const id = await saveId(v);
    const blob = await v.get(id);
    // fake-indexeddb's structured clone does not round-trip a jsdom Blob, so only check presence here;
    // the stored byte count is verified through usage().
    expect(blob).toBeDefined();
    expect(await v.usage()).toEqual({ bytes: 100, count: 1 });
    expect(await v.get("missing")).toBeUndefined();
  });

  it("evicts the oldest clip when a save pushes usage over the cap", async () => {
    const v = createVideos(db, { capBytes: 300 });
    const first = await saveId(v);
    const second = await saveId(v);
    const third = await saveId(v);
    const fourth = await saveId(v);
    expect(await v.get(first)).toBeUndefined();
    for (const id of [second, third, fourth]) expect(await v.get(id)).toBeDefined();
    expect(await v.usage()).toEqual({ bytes: 300, count: 3 });
  });

  it("skips a pinned oldest clip", async () => {
    const v = createVideos(db, { capBytes: 300 });
    const first = await saveId(v);
    const second = await saveId(v);
    await saveId(v);
    await v.setPinned(first, true);
    await saveId(v);
    expect(await v.get(first)).toBeDefined();
    expect(await v.get(second)).toBeUndefined();
  });

  it("evict returns removed ids and never removes pinned clips", async () => {
    const v = createVideos(db);
    const a = await saveId(v);
    const b = await saveId(v);
    const c = await saveId(v);
    await v.setPinned(a, true);
    expect(await v.evict(100)).toEqual([b, c]);
    expect(await v.usage()).toEqual({ bytes: 100, count: 1 });
  });

  it("evicts one clip and retries after a QuotaExceededError", async () => {
    const v0 = createVideos(db);
    const old = await saveId(v0);
    let calls = 0;
    const v = createVideos(db, {
      write: async (r) => {
        calls += 1;
        if (calls === 1) throw quotaError();
        await db.put("videos", r);
      },
    });
    const r = await v.save(clip(), { durationSec: 1 });
    expect(r.ok).toBe(true);
    expect(calls).toBe(2);
    expect(await v0.get(old)).toBeUndefined();
  });

  it("returns reason quota without throwing when only pinned clips remain", async () => {
    const v0 = createVideos(db);
    const pinned = await saveId(v0);
    await v0.setPinned(pinned, true);
    const v = createVideos(db, {
      write: async () => {
        throw quotaError();
      },
    });
    await expect(v.save(clip(), { durationSec: 1 })).resolves.toEqual({ ok: false, reason: "quota" });
    expect(await v0.get(pinned)).toBeDefined();
  });

  it("rethrows errors that are not quota errors", async () => {
    const v = createVideos(db, {
      write: async () => {
        throw new Error("boom");
      },
    });
    await expect(v.save(clip(), { durationSec: 1 })).rejects.toThrow("boom");
  });

  it("keeps a single clip larger than the cap and evicts every other unpinned clip", async () => {
    const v = createVideos(db, { capBytes: 300 });
    const a = await saveId(v);
    const b = await saveId(v);
    const big = await v.save(clip(500), { durationSec: 5 });
    if (!big.ok) throw new Error("expected ok");
    expect(await v.get(a)).toBeUndefined();
    expect(await v.get(b)).toBeUndefined();
    expect(await v.get(big.id)).toBeDefined();
    expect(await v.usage()).toEqual({ bytes: 500, count: 1 });
  });

  it("evicts all unpinned clips and returns quota when every write hits QuotaExceededError", async () => {
    const v0 = createVideos(db);
    const a = await saveId(v0);
    const b = await saveId(v0);
    const keep = await saveId(v0);
    await v0.setPinned(keep, true);
    const v = createVideos(db, {
      write: async () => {
        throw quotaError();
      },
    });
    await expect(v.save(clip(), { durationSec: 1 })).resolves.toEqual({ ok: false, reason: "quota" });
    expect(await v0.get(a)).toBeUndefined();
    expect(await v0.get(b)).toBeUndefined();
    expect(await v0.get(keep)).toBeDefined();
  });

  it("still returns ok when the post-save evict fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing = new Proxy(db, {
      get(target, prop) {
        if (prop === "getAllFromIndex") return () => Promise.reject(new Error("evict boom"));
        const value = Reflect.get(target, prop, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const v = createVideos(failing);
    const r = await v.save(clip(), { durationSec: 1 });
    expect(r.ok).toBe(true);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("removes a clip by id", async () => {
    const v = createVideos(db);
    const a = await saveId(v);
    const b = await saveId(v);
    await v.remove(a);
    await v.remove("missing");
    expect(await v.get(a)).toBeUndefined();
    expect(await v.get(b)).toBeDefined();
    expect(await v.usage()).toEqual({ bytes: 100, count: 1 });
  });

  it("keeps an analysis listed after its clip is evicted", async () => {
    const store = createStore(db);
    const id = await saveId(store.videos);
    const a = await store.analyses.put({
      mode: "single",
      techniqueId: "curl",
      level: "beginner",
      result: {},
      videoId: id,
    });
    expect(await store.videos.evict(0)).toEqual([id]);
    expect((await store.analyses.list()).map((x) => x.id)).toEqual([a.id]);
    expect(await store.videos.get(id)).toBeUndefined();
  });
});

describe("requestPersistence", () => {
  it("returns false when the storage API is missing", async () => {
    expect(await requestPersistence()).toBe(false);
  });
});
