// Sequence sessions for the Progress "Sequences" block. They never feed per-technique stats (scoreOf is null).
import { techniqueIndex } from "@/content/client";
import { asStored } from "@/lib/results/sequenceView";
import type { AnalysisRecord } from "@/lib/store/types";

export type SequenceEntry = { id: string; createdAt: string; count: number; score: number | null; names: string[] };

const NAMES = new Map(techniqueIndex.map((t) => [t.id, t.name]));
const SHOWN = 3;

/** Non-legacy sequence records with an ok or refilm outcome, newest first. */
export function recentSequences(records: AnalysisRecord[], n = 10): SequenceEntry[] {
  return records
    .flatMap((record) => {
      const stored = asStored(record);
      if (!stored) return [];
      const skills = stored.result.skills;
      const names = skills.slice(0, SHOWN).map((s) => NAMES.get(s.techniqueId) ?? s.techniqueId);
      if (skills.length > SHOWN) names.push(`+${skills.length - SHOWN} more`);
      return [
        {
          id: record.id,
          createdAt: record.createdAt,
          count: skills.length,
          score: stored.status === "ok" ? stored.result.overallScore : null,
          names,
        },
      ];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, n);
}
