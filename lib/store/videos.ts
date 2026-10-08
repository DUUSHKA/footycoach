import { base, now } from "./common";
import type { FootyDb } from "./db";
import type { VideoRecord } from "./types";

export const VIDEO_CAP_BYTES = 1_000_000_000;

export type SaveResult = { ok: true; id: string } | { ok: false; reason: "quota" };

export interface Videos {
  save(blob: Blob, meta: { durationSec: number }): Promise<SaveResult>;
  get(id: string): Promise<Blob | undefined>;
  setPinned(id: string, pinned: boolean): Promise<void>;
  remove(id: string): Promise<void>;
  usage(): Promise<{ bytes: number; count: number }>;
  evict(capBytes?: number, keepId?: string): Promise<string[]>;
}

export interface VideoOptions {
  capBytes?: number;
  write?: (r: VideoRecord) => Promise<void>;
}

const isQuota = (err: unknown) => (err as { name?: string } | null)?.name === "QuotaExceededError";

export function createVideos(db: FootyDb, opts: VideoOptions = {}): Videos {
  const cap = opts.capBytes ?? VIDEO_CAP_BYTES;
  const write = opts.write ?? ((r: VideoRecord) => db.put("videos", r).then(() => undefined));

  // Records oldest first (createdAt index order).
  const oldestFirst = () => db.getAllFromIndex("videos", "createdAt");

  async function evict(capBytes = cap, keepId?: string): Promise<string[]> {
    const all = await oldestFirst();
    let total = all.reduce((sum, v) => sum + v.bytes, 0);
    const removed: string[] = [];
    for (const v of all) {
      if (total <= capBytes) break;
      if (v.pinned || v.id === keepId) continue;
      await db.delete("videos", v.id);
      total -= v.bytes;
      removed.push(v.id);
    }
    return removed;
  }

  async function save(blob: Blob, meta: { durationSec: number }): Promise<SaveResult> {
    const rec: VideoRecord = {
      ...base(),
      id: crypto.randomUUID(),
      blob,
      bytes: blob.size,
      durationSec: meta.durationSec,
      pinned: false,
      createdAt: now(),
    };
    for (;;) {
      try {
        await write(rec);
        break;
      } catch (err) {
        // Only quota errors are handled here; anything else is a programming/DB error for the caller's crash log.
        if (!isQuota(err)) throw err;
        const oldest = (await oldestFirst()).find((v) => !v.pinned);
        if (!oldest) return { ok: false, reason: "quota" };
        await db.delete("videos", oldest.id);
      }
    }
    try {
      await evict(cap, rec.id);
    } catch (err) {
      // The clip is already saved; a failed cleanup must not turn that into a failed save.
      console.error("Video eviction after save failed", err);
    }
    return { ok: true, id: rec.id };
  }

  return {
    save,
    evict,
    async get(id) {
      return (await db.get("videos", id))?.blob;
    },
    async setPinned(id, pinned) {
      const tx = db.transaction("videos", "readwrite");
      const rec = await tx.store.get(id);
      if (rec) await tx.store.put({ ...rec, pinned });
      await tx.done;
    },
    async remove(id) {
      await db.delete("videos", id);
    },
    async usage() {
      const all = await db.getAll("videos");
      return { bytes: all.reduce((sum, v) => sum + v.bytes, 0), count: all.length };
    },
  };
}

export async function requestPersistence(): Promise<boolean> {
  return (await navigator.storage?.persist?.()) ?? false;
}
