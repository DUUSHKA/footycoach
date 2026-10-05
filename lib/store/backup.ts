// Backup and restore of all records except videos (videos are too large and stay on the device).
//
// ExportFile = { app, formatVersion: 1, exportedAt, profile?, analyses, drills, badges }.
// Import validates the whole file with Zod first, then writes every store in ONE readwrite
// transaction, skipping ids that already exist. The profile is only written if none exists.
// The old-app (legacy) field mapping is documented at the top of ./legacy.ts.
import { ExportFileSchema } from "./schemas";
import type { Store } from "./store";
import type { AnalysisRecord, BadgeRecord, DrillCompletion, Profile } from "./types";

export interface ExportFile {
  app: "footycoach";
  formatVersion: 1;
  exportedAt: string;
  profile?: Profile;
  analyses: AnalysisRecord[];
  drills: DrillCompletion[];
  badges: BadgeRecord[];
}

export interface Added {
  analyses: number;
  drills: number;
  badges: number;
  profile: boolean;
}

export type ImportResult =
  | { ok: true; added: Added & { skipped?: number } }
  | { ok: false; message: string };

export const NOT_A_BACKUP = "That file isn't a FootyCoach backup.";
export const NEWER_BACKUP = "This backup is from a newer version of FootyCoach.";

export async function exportAll(store: Store): Promise<ExportFile> {
  const profile = await store.profile.get();
  return {
    app: "footycoach",
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    ...(profile ? { profile } : {}),
    analyses: await store.analyses.list(),
    drills: await store.drills.list(),
    badges: await store.badges.list(),
  };
}

export type Records = Pick<ExportFile, "profile" | "analyses" | "drills" | "badges">;

/** Write all records in one transaction, skipping existing ids. Never throws. */
export async function writeRecords(store: Store, rec: Records): Promise<ImportResult> {
  const added: Added = { analyses: 0, drills: 0, badges: 0, profile: false };
  const tx = store.db.transaction(["analyses", "drills", "badges", "profile"], "readwrite");
  try {
    for (const a of rec.analyses) {
      if (!(await tx.objectStore("analyses").get(a.id))) {
        await tx.objectStore("analyses").put(a);
        added.analyses += 1;
      }
    }
    for (const d of rec.drills) {
      if (!(await tx.objectStore("drills").get(d.id))) {
        await tx.objectStore("drills").put(d);
        added.drills += 1;
      }
    }
    for (const b of rec.badges) {
      if (!(await tx.objectStore("badges").get(b.id))) {
        await tx.objectStore("badges").put(b);
        added.badges += 1;
      }
    }
    if (rec.profile && !(await tx.objectStore("profile").get("profile"))) {
      await tx.objectStore("profile").put({ ...rec.profile, id: "profile" });
      added.profile = true;
    }
    await tx.done;
    return { ok: true, added };
  } catch (err) {
    try {
      tx.abort();
    } catch {
      // already finished or aborted
    }
    await tx.done.catch(() => undefined);
    const detail = err instanceof Error ? err.message : "unknown error";
    return { ok: false, message: `Could not import the file: ${detail}` };
  }
}

export async function importAll(store: Store, file: unknown): Promise<ImportResult> {
  const version = (file as { formatVersion?: unknown } | null)?.formatVersion;
  if (
    typeof file === "object" &&
    file !== null &&
    (file as { app?: unknown }).app === "footycoach" &&
    typeof version === "number" &&
    version > 1
  ) {
    return { ok: false, message: NEWER_BACKUP };
  }
  const parsed = ExportFileSchema.safeParse(file);
  if (!parsed.success) return { ok: false, message: NOT_A_BACKUP };
  return writeRecords(store, parsed.data as Records);
}

export function isLegacyDump(file: unknown): boolean {
  if (typeof file !== "object" || file === null || Array.isArray(file)) return false;
  const keys = Object.keys(file);
  return keys.length > 0 && keys.every((k) => k.startsWith("footycoach_"));
}
