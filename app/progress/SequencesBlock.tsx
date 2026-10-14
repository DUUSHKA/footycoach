import Link from "next/link";
import type { SequenceEntry } from "@/lib/progress/sequences";
import { absoluteDay } from "@/lib/progress/dates";
import { Block } from "./Block";
import styles from "./progress.module.css";

/** Sequence sessions, newest first. They are not scored per technique, so they get their own list. */
export function SequencesBlock({ sequences }: { sequences: SequenceEntry[] }) {
  if (sequences.length === 0) return null;
  return (
    <Block title="Sequences">
      <ul className={styles.list}>
        {sequences.map((s) => (
          <li key={s.id}>
            <Link href={`/results/${s.id}`} className={styles.sequence}>
              <span className={styles.sequenceHead}>
                <span>{absoluteDay(s.createdAt)}</span>
                <span>{`${s.count} ${s.count === 1 ? "technique" : "techniques"}`}</span>
                <span className={styles.sequenceScore}>{s.score === null ? "Refilm" : s.score}</span>
              </span>
              <span className={styles.muted}>{s.names.join(", ")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Block>
  );
}
