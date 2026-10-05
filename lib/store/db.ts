import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  AnalysisRecord,
  BadgeRecord,
  CrashEntry,
  DrillCompletion,
  Profile,
  VideoRecord,
} from "./types";

export interface FootyDB extends DBSchema {
  analyses: {
    key: string;
    value: AnalysisRecord;
    indexes: { techniqueId: string; createdAt: string };
  };
  videos: { key: string; value: VideoRecord; indexes: { createdAt: string } };
  profile: { key: string; value: Profile };
  drills: { key: string; value: DrillCompletion };
  badges: { key: string; value: BadgeRecord };
  crashLog: { key: string; value: CrashEntry };
}

export type FootyDb = IDBPDatabase<FootyDB>;

export function openDb(name = "footycoach"): Promise<FootyDb> {
  return openDB<FootyDB>(name, 1, {
    upgrade(db) {
      const analyses = db.createObjectStore("analyses", { keyPath: "id" });
      analyses.createIndex("techniqueId", "techniqueId");
      analyses.createIndex("createdAt", "createdAt");
      const videos = db.createObjectStore("videos", { keyPath: "id" });
      videos.createIndex("createdAt", "createdAt");
      db.createObjectStore("profile", { keyPath: "id" });
      db.createObjectStore("drills", { keyPath: "id" });
      db.createObjectStore("badges", { keyPath: "id" });
      db.createObjectStore("crashLog", { keyPath: "id" });
    },
  });
}
