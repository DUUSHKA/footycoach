import Link from "next/link";
import type { ShotEntry } from "@/lib/progress/shots";
import { absoluteDay } from "@/lib/progress/dates";
import { SHOT_MODE_LABELS, ZONE_LABELS } from "@/lib/shot/labels";
import { Block } from "./Block";
import styles from "./progress.module.css";

/** Shot sessions, newest first. They are not scored per technique, so they get their own list. */
export function ShotsBlock({ shots }: { shots: ShotEntry[] }) {
  if (shots.length === 0) return null;
  return (
    <Block title="Shots">
      <ul className={styles.list}>
        {shots.map((s) => (
          <li key={s.id}>
            <Link href={`/results/${s.id}`} className={styles.sequence}>
              <span className={styles.sequenceHead}>
                <span>{absoluteDay(s.createdAt)}</span>
                <span>{SHOT_MODE_LABELS[s.mode]}</span>
                {s.status === "refilm" ? (
                  <span className={styles.sequenceScore}>Refilm</span>
                ) : (
                  <>
                    <span>{ZONE_LABELS[s.zone]}</span>
                    <span className={styles.sequenceScore}>{`${s.mph} mph`}</span>
                  </>
                )}
              </span>
              {s.status === "ok" && (
                <span className={styles.muted}>{`${s.source} · vs semi-pro: ${s.goalChanceSemiPro}%`}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Block>
  );
}
