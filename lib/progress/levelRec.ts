// Level banner rules: when the recommendation shows, and what Move / Stay write to the profile.
import type { Level } from "@/content/schema";
import type { ProfileInput } from "@/lib/store/store";
import type { AnalysisRecord, Profile } from "@/lib/store/types";
import { LEVEL_LABELS } from "./labels";
import { recommendLevel } from "./level";
import { scored } from "./score";

const HISTORY_LIMIT = 20;

/** The recommendation to show, or null: needs a saved profile and no dismissal since the newest scored session. */
export function levelBanner(records: AnalysisRecord[], profile: Profile | undefined) {
  if (!profile) return null;
  const rec = recommendLevel(records, profile.level);
  if (!rec) return null;
  const newest = scored(records)[0]?.record.createdAt;
  const dismissed = profile.levelRecDismissedAt;
  if (dismissed && newest && dismissed >= newest) return null;
  return rec;
}

function inputOf(profile: Profile): ProfileInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, userId, schemaVersion, ...rest } = profile;
  return rest;
}

/** Moves to `to`, logs it in levelHistory (newest last, capped) and hides the banner until a newer scored session. */
export function moveLevel(profile: Profile, to: Level, at: string): ProfileInput {
  const entry = { level: to, at, note: `Moved from ${LEVEL_LABELS[profile.level]}` };
  return {
    ...inputOf(profile),
    level: to,
    levelHistory: [...(profile.levelHistory ?? []), entry].slice(-HISTORY_LIMIT),
    levelRecDismissedAt: at,
  };
}

export function stayLevel(profile: Profile, at: string): ProfileInput {
  return { ...inputOf(profile), levelRecDismissedAt: at };
}
