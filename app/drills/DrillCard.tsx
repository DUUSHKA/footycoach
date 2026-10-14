"use client";

import Link from "next/link";
import { useState } from "react";
import { techniqueIndex } from "@/content/client";
import type { Drill } from "@/content/schema";
import { Button } from "@/components/ui";
import { completionStats } from "@/lib/drills/library";
import { dayKey, dayLabel } from "@/lib/progress/dates";
import type { DrillCompletion } from "@/lib/store/types";
import styles from "./drills.module.css";

type Props = {
  drill: Drill;
  completions: DrillCompletion[];
  now?: Date;
  onToggle: (drillId: string, day: string, done: boolean) => Promise<void>;
  onError: (err: unknown) => Promise<void>;
};

const isNone = (cones: string) => /^none( needed)?\.?$/i.test(cones.trim());

export function DrillCard({ drill, completions, now, onToggle, onError }: Props) {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = now ?? new Date();
  const stats = completionStats(completions, drill.id, today);
  const techniques = drill.techniqueIds.flatMap((id) => techniqueIndex.find((t) => t.id === id) ?? []);

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // Re-read the clock at click time so a page left open past midnight acts on the new day.
      const clickNow = now ?? new Date();
      const day = dayKey(clickNow.toISOString());
      await onToggle(drill.id, day, completionStats(completions, drill.id, clickNow).doneToday);
    } catch (err) {
      setFailed(true);
      await onError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={styles.card}>
      <header className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{drill.name}</h2>
        <span className={`${styles.chip} ${styles[`diff${drill.difficulty}`]}`}>{drill.difficulty}</span>
      </header>
      <p className={styles.dose}>{`${drill.sets} × ${drill.reps}`}</p>
      <p className={styles.setup}>{isNone(drill.cones) ? "No setup needed" : `Setup: ${drill.cones}`}</p>
      <p className={styles.desc}>{drill.desc}</p>
      {techniques.length > 0 ? (
        <p className={styles.trains}>
          Trains:{" "}
          {techniques.map((t, i) => (
            <span key={t.id}>
              {i > 0 ? ", " : ""}
              <Link href={`/technique/${t.id}`} className={styles.link}>
                {t.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      {stats.count > 0 && stats.lastAt ? (
        <p className={styles.stats}>
          {`Done ${stats.count} ${stats.count === 1 ? "time" : "times"} · last ${dayLabel(stats.lastAt, today)}`}
        </p>
      ) : null}
      <Button
        variant={stats.doneToday ? "secondary" : "primary"}
        pressed={stats.doneToday}
        disabled={busy}
        onClick={toggle}
      >
        {stats.doneToday ? "Done today" : "Mark done today"}
      </Button>
      {failed ? (
        <p role="alert" className={styles.error}>
          Couldn&apos;t save. Try again.
        </p>
      ) : null}
    </article>
  );
}
