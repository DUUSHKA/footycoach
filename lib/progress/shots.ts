// Shot sessions for the Progress "Shots" block. They never feed per-technique stats (scoreOf is null).
import { shotRowFacts } from "@/lib/results/shotView";
import type { ShotMode, Zone } from "@/lib/shot/ids";
import type { AnalysisRecord } from "@/lib/store/types";

export type ShotEntry = {
  id: string;
  createdAt: string;
  /** "refilm" rows carry no trustworthy zone, speed or keeper chance. */
  status: "ok" | "refilm";
  mode: ShotMode;
  zone: Zone;
  mph: number;
  source: "Measured" | "Estimated from power";
  goalChanceSemiPro: number;
};

/** Non-legacy shot records with an ok or refilm outcome, newest first. Corrections are applied. */
export function recentShots(records: AnalysisRecord[], n = 10): ShotEntry[] {
  return records
    .flatMap((record) => {
      const facts = shotRowFacts(record);
      return facts ? [{ id: record.id, createdAt: record.createdAt, ...facts }] : [];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, n);
}
