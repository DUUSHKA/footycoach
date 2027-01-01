// Import of the old app's localStorage dump (every footycoach_* key as one JSON object).
//
// Field mapping (from old/app/lib/storage.ts and old/app/lib/types.ts):
// - footycoach_gemini_v1  SkillHistory { [skillId]: {score, date, ...}[] }
//     -> one AnalysisRecord per entry: mode "single", techniqueId = skillId, result = entry as-is,
//        legacy: true, id `legacy:<skillId>:<rawDate>:<score>:<n>` (n counts identical date/score pairs
//        in that technique, 0-based). Content keys survive the old app's .slice(-20) cap and deletions.
//        createdAt from entry.date, which is "Mar 10" with no year: see ./legacyDates.ts.
// - footycoach_shots_v1   ShotHistoryEntry[]
//     -> mode "shot", techniqueId "shot", result = entry, id `legacy-shot:<entry.id>`, createdAt from entry.date.
// - footycoach_drills_v1  { "<category>:<index>": timestampMs }
//     -> DrillCompletion via drills[].legacyKey; id `legacy-drill:<key>`; unknown keys counted in skipped.
// - footycoach_profile_v1 Profile (all strings). Findings from old/app/page.tsx (profile form, ~line 2447):
//     units "imperial": heightFt = feet, heightIn = inches, weight = lbs.
//     units "metric":   heightFt holds CENTIMETRES (heightIn unused), weight = kg.
//     -> heightCm (ft/in converted, 1 decimal), weightKg (lbs converted, 1 decimal), age parsed,
//        level label -> Level id (unknown -> intermediate), foot case-insensitive (else right).
// - Badges were never stored; they are derived with deriveBadges and written in the same transaction.
// - footycoach_crash_log is ignored.
import { drills as allDrills } from "@/content/drills";
import type { Level } from "@/content/schema";
import { IMPORT_FAILED, NOT_A_BACKUP, writeRecords, type ImportResult } from "./backup";
import { deriveBadges } from "./badges";
import { inferLegacyDates } from "./legacyDates";
import { base, now } from "./common";
import type { Store } from "./store";
import type { AnalysisRecord, BadgeRecord, DrillCompletion, Profile } from "./types";

const LEVELS: Record<string, Level> = {
  beginner: "beginner",
  intermediate: "intermediate",
  advanced: "advanced",
  "semi-pro": "semi_pro",
  professional: "professional",
  elite: "elite",
};
const CM_PER_FT = 30.48;
const CM_PER_IN = 2.54;
const KG_PER_LB = 0.45359237;

const round1 = (n: number) => Math.round(n * 10) / 10;
const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").trim());
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const iso = (v: unknown, fallback: string) => {
  const ms = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : fallback;
};

class BadFile extends Error {}
const bad = (): never => {
  throw new BadFile();
};

function parseKey(dump: Record<string, string>, key: string): unknown {
  if (!(key in dump)) return undefined;
  try {
    return JSON.parse(dump[key]);
  } catch {
    return bad();
  }
}

function mapLevel(label: unknown): Level {
  return LEVELS[String(label ?? "").trim().toLowerCase()] ?? "intermediate";
}

function mapProfile(raw: unknown): Profile | undefined {
  if (!isObj(raw)) return undefined;
  const imperial = String(raw.units).toLowerCase() === "imperial";
  const ft = num(raw.heightFt);
  const inches = num(raw.heightIn) ?? 0;
  const heightCm = ft === undefined ? undefined : round1(imperial ? ft * CM_PER_FT + inches * CM_PER_IN : ft);
  const w = num(raw.weight);
  const weightKg = w === undefined ? undefined : round1(imperial ? w * KG_PER_LB : w);
  const foot = String(raw.foot ?? "").toLowerCase();
  const age = num(raw.age);
  const position = typeof raw.position === "string" && raw.position ? raw.position : undefined;
  return {
    ...base(),
    id: "profile",
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Player",
    ...(age !== undefined ? { age } : {}),
    ...(heightCm !== undefined ? { heightCm } : {}),
    ...(weightKg !== undefined ? { weightKg } : {}),
    foot: foot === "left" || foot === "both" ? foot : "right",
    level: mapLevel(raw.level),
    ...(position ? { position } : {}),
    units: imperial ? "imperial" : "metric",
    proGender: "all",
  };
}

function mapAnalyses(history: unknown, shots: unknown, level: Level, at: string): AnalysisRecord[] {
  const out: AnalysisRecord[] = [];
  if (history !== undefined) {
    if (!isObj(history)) bad();
    for (const [techniqueId, entries] of Object.entries(history as Record<string, unknown>)) {
      if (!Array.isArray(entries)) bad();
      const list = entries as unknown[];
      const dates = inferLegacyDates(
        list.map((e) => (isObj(e) ? e.date : undefined)),
        new Date(at),
      );
      const seen = new Map<string, number>();
      list.forEach((e, i) => {
        if (!isObj(e) || typeof e.score !== "number") bad();
        const key = `${String((e as { date?: unknown }).date ?? "")}:${(e as { score: number }).score}`;
        const n = seen.get(key) ?? 0;
        seen.set(key, n + 1);
        out.push({
          ...base(),
          id: `legacy:${techniqueId}:${key}:${n}`,
          mode: "single",
          techniqueId,
          level,
          result: e,
          legacy: true,
          createdAt: dates[i],
        });
      });
    }
  }
  if (shots !== undefined) {
    if (!Array.isArray(shots)) bad();
    for (const s of shots as unknown[]) {
      if (!isObj(s) || typeof s.id !== "string") bad();
      const e = s as { id: string; date?: unknown };
      out.push({
        ...base(),
        id: `legacy-shot:${e.id}`,
        mode: "shot",
        techniqueId: "shot",
        level,
        result: s,
        legacy: true,
        createdAt: iso(e.date, at),
      });
    }
  }
  return out;
}

function mapDrills(raw: unknown): { drills: DrillCompletion[]; skipped: number } {
  if (raw === undefined) return { drills: [], skipped: 0 };
  if (!isObj(raw)) bad();
  const drills: DrillCompletion[] = [];
  let skipped = 0;
  for (const [key, ms] of Object.entries(raw as Record<string, unknown>)) {
    const drill = allDrills.find((d) => d.legacyKey === key);
    if (!drill || typeof ms !== "number" || !Number.isFinite(ms)) {
      skipped += 1;
      continue;
    }
    drills.push({ ...base(), id: `legacy-drill:${key}`, drillId: drill.id, completedAt: new Date(ms).toISOString() });
  }
  return { drills, skipped };
}

export async function importLegacy(store: Store, dump: Record<string, string>): Promise<ImportResult> {
  try {
    const history = parseKey(dump, "footycoach_gemini_v1");
    const shots = parseKey(dump, "footycoach_shots_v1");
    const drillsRaw = parseKey(dump, "footycoach_drills_v1");
    const profileRaw = parseKey(dump, "footycoach_profile_v1");
    if ([history, shots, drillsRaw, profileRaw].every((v) => v === undefined)) return bad();

    const at = now();
    const profile = mapProfile(profileRaw);
    const analyses = mapAnalyses(history, shots, profile?.level ?? "intermediate", at);
    const { drills, skipped } = mapDrills(drillsRaw);

    const existing = await store.analyses.list();
    const known = new Set(existing.map((a) => a.id));
    const merged = [...existing, ...analyses.filter((a) => !known.has(a.id))];
    const badges: BadgeRecord[] = deriveBadges(merged).map((badgeId) => ({
      ...base(),
      id: `badge:${badgeId}`,
      badgeId,
      earnedAt: at,
    }));

    const res = await writeRecords(store, { profile, analyses, drills, badges });
    return res.ok ? { ok: true, added: { ...res.added, skipped } } : res;
  } catch (err) {
    if (err instanceof BadFile) return { ok: false, message: NOT_A_BACKUP };
    console.error(err);
    return { ok: false, message: IMPORT_FAILED };
  }
}
