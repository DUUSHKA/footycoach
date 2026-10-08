import type { Detail } from "@/lib/results/view";
import styles from "./sections.module.css";

export function ScoreNotes({ detail }: { detail: Detail }) {
  return (
    <div className={styles.item}>
      <p className={styles.text}>{detail.summary}</p>
      <p className={styles.muted}>{detail.confidenceReason}</p>
      {detail.insufficientEvidence ? (
        <p className={styles.muted}>Limited visibility: some checkpoints weren&apos;t visible.</p>
      ) : null}
    </div>
  );
}
