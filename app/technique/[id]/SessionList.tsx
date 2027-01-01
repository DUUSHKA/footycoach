import Link from "next/link";
import { Icon } from "@/components/ui";
import { dayKey, dayLabel } from "@/lib/progress/dates";
import { scoreOf } from "@/lib/progress/score";
import type { AnalysisRecord } from "@/lib/store/types";
import styles from "./technique.module.css";

const isRefilm = (r: AnalysisRecord) =>
  typeof r.result === "object" && r.result !== null && (r.result as { status?: unknown }).status === "refilm";

const modeLabel = (r: AnalysisRecord) => (r.legacy ? "Imported" : r.mode === "consistency" ? "Several reps" : "One rep");

function Row({ record }: { record: AnalysisRecord }) {
  const score = scoreOf(record);
  const refilm = isRefilm(record);
  return (
    <Link href={`/results/${record.id}`} className={styles.row}>
      <span className={styles.rowMode}>{modeLabel(record)}</span>
      <span className={styles.rowScore}>
        {refilm ? "Refilm" : (score ?? "No score")}
        {refilm && score !== null ? <span className={styles.muted}>{` ${score}`}</span> : null}
      </span>
      <span className={styles.chevron}>
        <Icon name="chevron" />
      </span>
    </Link>
  );
}

/** Sessions grouped by local day, newest first. */
export function SessionList({ records, now }: { records: AnalysisRecord[]; now: Date }) {
  // Sequence and shot sessions have their own lists on Progress; never show them as a single rep.
  const sorted = records.filter((r) => r.mode !== "sequence" && r.mode !== "shot").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const groups: { key: string; label: string; items: AnalysisRecord[] }[] = [];
  for (const r of sorted) {
    const key = dayKey(r.createdAt);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(r);
    else groups.push({ key, label: dayLabel(r.createdAt, now), items: [r] });
  }
  return (
    <div className={styles.groups}>
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label} className={styles.group}>
          <h3 className={styles.day}>{g.label}</h3>
          <ul className={styles.list}>
            {g.items.map((r) => (
              <li key={r.id}>
                <Row record={r} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
