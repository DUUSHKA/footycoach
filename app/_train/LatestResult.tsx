import Link from "next/link";
import { Icon } from "@/components/ui";
import { dayLabel } from "@/lib/progress/dates";
import { signed } from "@/lib/progress/labels";
import { previousScored, scored } from "@/lib/progress/score";
import type { AnalysisRecord } from "@/lib/store/types";
import { techniqueName } from "../progress/names";
import styles from "./train.module.css";

/** The newest scored session and its change since the one before; nothing until something is scored. */
export function LatestResult({ items, now }: { items: AnalysisRecord[]; now: Date }) {
  const [latest] = scored(items);
  if (!latest) return null;
  const { record, score } = latest;
  const prev = previousScored(items, record);
  const change = prev ? Math.round(score - prev.score) : null;
  return (
    <Link href={`/results/${record.id}`} className={styles.latest}>
      <span className={styles.latestText}>
        <span className={styles.latestLabel}>{`Latest result · ${dayLabel(record.createdAt, now)}`}</span>
        <span className={styles.latestName}>{techniqueName(record.techniqueId)}</span>
      </span>
      {change === null ? null : (
        <span className={styles.latestChange} data-down={change < 0 ? "" : undefined}>
          {signed(change)}
        </span>
      )}
      <span className={styles.latestScore}>{Math.round(score)}</span>
      <Icon name="chevron" />
    </Link>
  );
}
