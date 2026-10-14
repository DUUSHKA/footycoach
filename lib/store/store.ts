import { dayKey } from "@/lib/progress/dates";
import { base, newestFirst, now } from "./common";
import { openDb, type FootyDb } from "./db";
import type {
  AnalysisRecord,
  BadgeRecord,
  BaseRecord,
  CrashEntry,
  DrillCompletion,
  Profile,
} from "./types";
import { createVideos, type Videos } from "./videos";

export { openDb } from "./db";
export type { FootyDb } from "./db";

const CRASH_LIMIT = 200;

export type AnalysisInput = Omit<AnalysisRecord, keyof BaseRecord | "createdAt">;
export type ProfileInput = Omit<Profile, keyof BaseRecord>;

export interface Store {
  /** Raw database handle, used by backup and import for single-transaction writes. */
  db: FootyDb;
  analyses: {
    put(r: AnalysisInput): Promise<AnalysisRecord>;
    get(id: string): Promise<AnalysisRecord | undefined>;
    list(opts?: { techniqueId?: string }): Promise<AnalysisRecord[]>;
    /** Merges the patch into the record; id, userId, schemaVersion and createdAt never change. Undefined for a missing id. */
    update(id: string, patch: Partial<AnalysisInput>): Promise<AnalysisRecord | undefined>;
    /** Deletes the record and its clip, unless another record still uses that clip. A missing id is a no-op. */
    remove(id: string): Promise<void>;
  };
  videos: Videos;
  profile: {
    get(): Promise<Profile | undefined>;
    set(p: ProfileInput): Promise<Profile>;
  };
  drills: {
    complete(drillId: string): Promise<void>;
    /** Deletes every completion of the drill whose local calendar day is `day` (YYYY-MM-DD). */
    uncomplete(drillId: string, day: string): Promise<void>;
    list(): Promise<DrillCompletion[]>;
  };
  badges: { award(badgeId: string): Promise<void>; list(): Promise<BadgeRecord[]> };
  crashLog: { add(context: string, message: string): Promise<void>; list(): Promise<CrashEntry[]> };
}

export function createStore(db: FootyDb): Store {
  return {
    db,
    videos: createVideos(db),
    analyses: {
      async put(r) {
        const rec: AnalysisRecord = { ...r, ...base(), id: crypto.randomUUID(), createdAt: now() };
        await db.put("analyses", rec);
        return rec;
      },
      get: (id) => db.get("analyses", id),
      async list(opts) {
        const items = opts?.techniqueId
          ? await db.getAllFromIndex("analyses", "techniqueId", opts.techniqueId)
          : await db.getAll("analyses");
        return newestFirst(items, (a) => a.createdAt);
      },
      async update(id, patch) {
        const tx = db.transaction("analyses", "readwrite");
        const rec = await tx.store.get(id);
        if (!rec) {
          await tx.done;
          return undefined;
        }
        const { id: _id, userId, schemaVersion, createdAt } = rec;
        const next: AnalysisRecord = { ...rec, ...patch, id: _id, userId, schemaVersion, createdAt };
        await tx.store.put(next);
        await tx.done;
        return next;
      },
      async remove(id) {
        const tx = db.transaction(["analyses", "videos"], "readwrite");
        const rec = await tx.objectStore("analyses").get(id);
        if (rec) {
          await tx.objectStore("analyses").delete(id);
          const { videoId } = rec;
          if (videoId) {
            const shared = (await tx.objectStore("analyses").getAll()).some((a) => a.videoId === videoId);
            if (!shared) await tx.objectStore("videos").delete(videoId);
          }
        }
        await tx.done;
      },
    },
    profile: {
      get: () => db.get("profile", "profile"),
      async set(p) {
        const rec: Profile = { ...p, ...base(), id: "profile" };
        await db.put("profile", rec);
        return rec;
      },
    },
    drills: {
      async complete(drillId) {
        await db.put("drills", { ...base(), id: crypto.randomUUID(), drillId, completedAt: now() });
      },
      async uncomplete(drillId, day) {
        const tx = db.transaction("drills", "readwrite");
        const all = await tx.store.getAll();
        await Promise.all(
          all.filter((d) => d.drillId === drillId && dayKey(d.completedAt) === day).map((d) => tx.store.delete(d.id)),
        );
        await tx.done;
      },
      async list() {
        return newestFirst(await db.getAll("drills"), (d) => d.completedAt);
      },
    },
    badges: {
      async award(badgeId) {
        const tx = db.transaction("badges", "readwrite");
        const id = `badge:${badgeId}`;
        if (!(await tx.store.get(id))) {
          await tx.store.put({ ...base(), id, badgeId, earnedAt: now() });
        }
        await tx.done;
      },
      async list() {
        return newestFirst(await db.getAll("badges"), (b) => b.earnedAt);
      },
    },
    crashLog: {
      async add(context, message) {
        const tx = db.transaction("crashLog", "readwrite");
        await tx.store.put({ ...base(), id: crypto.randomUUID(), at: now(), context, message });
        const all = newestFirst(await tx.store.getAll(), (c) => c.at);
        await Promise.all(all.slice(CRASH_LIMIT).map((c) => tx.store.delete(c.id)));
        await tx.done;
      },
      async list() {
        return newestFirst(await db.getAll("crashLog"), (c) => c.at);
      },
    },
  };
}

let singleton: Promise<Store> | undefined;

export function getStore(): Promise<Store> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available in this environment"));
  }
  if (!singleton) {
    const attempt = openDb().then(createStore);
    singleton = attempt;
    // Reset on failure so a later call retries instead of caching the rejection.
    attempt.catch(() => {
      if (singleton === attempt) singleton = undefined;
    });
  }
  return singleton;
}
