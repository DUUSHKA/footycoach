"use client";

import type { Level } from "@/content/schema";
import { Button, Card } from "@/components/ui";
import { LEVEL_LABELS } from "@/lib/progress/labels";
import styles from "./train.module.css";

type Props = {
  current: Level;
  rec: { direction: "up" | "down"; to: Level; avg: number; n: number };
  onMove: () => void;
  onStay: () => void;
  error?: string;
};

export function LevelBanner({ current, rec, onMove, onStay, error }: Props) {
  const to = LEVEL_LABELS[rec.to];
  const text =
    rec.direction === "up"
      ? `Your last ${rec.n} scores average ${rec.avg}. You may be ready for ${to}.`
      : `Your last ${rec.n} scores average ${rec.avg}. ${to} may suit you better for now.`;
  return (
    <section aria-label="Level recommendation">
      <Card>
        <p className={styles.bannerText}>{text}</p>
        {error ? <p role="status">{error}</p> : null}
        <div className={styles.bannerActions}>
          <Button onClick={onMove}>{`Move to ${to}`}</Button>
          <Button variant="secondary" onClick={onStay}>{`Stay at ${LEVEL_LABELS[current]}`}</Button>
        </div>
      </Card>
    </section>
  );
}
