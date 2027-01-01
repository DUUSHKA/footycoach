// Pure: what a share card says, from a stored record. Null when the result is not shareable
// (refilm, legacy, unreadable or unscored).
import { techniqueIndex } from "@/content/client";
import { absoluteDay, dayKey } from "@/lib/progress/dates";
import { LEVEL_LABELS, TIER_LABELS } from "@/lib/progress/labels";
import { skillTier } from "@/lib/progress/stats";
import { toConsistencyView } from "@/lib/results/consistencyView";
import { toView } from "@/lib/results/view";
import type { AnalysisRecord, Profile } from "@/lib/store/types";

export type CardModel = {
  technique: string;
  /** The score shown in the ring, 0-100. */
  scoreText: string;
  tierLabel?: string;
  subtitle: string;
  nameLine: string;
  dateLine: string;
};

function scoreAndTier(score: number): Pick<CardModel, "scoreText" | "tierLabel"> {
  const tier = skillTier(score);
  return { scoreText: String(score), ...(tier ? { tierLabel: TIER_LABELS[tier] } : {}) };
}

export function cardModel(
  record: AnalysisRecord,
  profile?: Pick<Profile, "name" | "level">,
  proName?: string,
): CardModel | null {
  const common = {
    technique: techniqueIndex.find((t) => t.id === record.techniqueId)?.name ?? "Analysis",
    nameLine: `${profile?.name.trim() || "Player"} · ${LEVEL_LABELS[profile?.level ?? record.level] ?? "Intermediate"}`,
    dateLine: absoluteDay(record.createdAt),
  };
  if (record.mode === "consistency") {
    const v = toConsistencyView(record);
    if (!v || v.status !== "ok") return null;
    const reps = `${v.repsDetected} ${v.repsDetected === 1 ? "rep" : "reps"}`;
    return { ...common, ...scoreAndTier(v.score), subtitle: `${reps} · ${v.rating}` };
  }
  const v = toView(record);
  if (!v || v.status !== "ok") return null;
  return {
    ...common,
    ...scoreAndTier(v.score),
    subtitle: proName ? `Closest to ${proName}` : "",
  };
}

/** footycoach-<technique>-<YYYY-MM-DD>.png */
export const cardFilename = (record: AnalysisRecord) =>
  `footycoach-${record.techniqueId}-${dayKey(record.createdAt)}.png`;
