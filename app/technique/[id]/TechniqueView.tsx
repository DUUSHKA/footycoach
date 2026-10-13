"use client";

import Link from "next/link";
import { useMemo } from "react";
import { techniqueIndex } from "@/content/client";
import type { Technique } from "@/content/schema";
import { defendingTechniques } from "@/content/techniques/defending";
import { dribblingTechniques } from "@/content/techniques/dribbling";
import { firstTouchTechniques } from "@/content/techniques/first_touch";
import { freestyleTechniques } from "@/content/techniques/freestyle";
import { passingTechniques } from "@/content/techniques/passing";
import { physicalTechniques } from "@/content/techniques/physical";
import { setPiecesTechniques } from "@/content/techniques/set_pieces";
import { shootingTechniques } from "@/content/techniques/shooting";
import { Button, Section } from "@/components/ui";
import { TIER_LABELS } from "@/lib/progress/labels";
import { skillTier, techniqueStats } from "@/lib/progress/stats";
import { useHistory } from "@/lib/store/hooks";
import type { Store } from "@/lib/store/store";
import { SessionList } from "./SessionList";
import styles from "./technique.module.css";

const details: readonly Technique[] = [
  ...shootingTechniques,
  ...dribblingTechniques,
  ...passingTechniques,
  ...firstTouchTechniques,
  ...defendingTechniques,
  ...physicalTechniques,
  ...freestyleTechniques,
  ...setPiecesTechniques,
];

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : "±0");

export function TechniqueView({ id, storeP, now }: { id: string; storeP?: Promise<Store>; now?: Date }) {
  const { items, loading } = useHistory(id, storeP);
  const stats = useMemo(() => techniqueStats(items).get(id), [items, id]);
  const summary = techniqueIndex.find((t) => t.id === id);
  const detail = details.find((t) => t.id === id);

  if (!summary || !detail) {
    return (
      <div className={styles.missing}>
        <p>This technique doesn&apos;t exist.</p>
        <Link href="/">Back to Train</Link>
      </div>
    );
  }

  const tier = stats ? skillTier(stats.best) : null;
  return (
    <div className={styles.view}>
      <header>
        <h1 className={styles.heading}>{`${summary.emoji} ${summary.name}`}</h1>
        <p className={styles.meta}>{[detail.alias, summary.difficulty].filter(Boolean).join(" · ")}</p>
      </header>
      {stats ? (
        <p className={styles.best}>
          {`Best ${stats.best}${tier ? ` · ${TIER_LABELS[tier]}` : ""}`}
          {stats.trend !== null ? <span className={styles.muted}>{` · ${signed(stats.trend)}`}</span> : null}
        </p>
      ) : null}
      <Button href={`/analyze?technique=${id}`}>Analyse a clip</Button>
      <Section title="Filming tips">
        <ul className={styles.tips}>
          {detail.filmingTips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </Section>
      <h2 className={styles.subheading}>Sessions</h2>
      {loading ? null : items.length === 0 ? (
        <p className={styles.muted}>No sessions yet. Analyse your first clip.</p>
      ) : (
        <SessionList records={items} now={now ?? new Date()} />
      )}
    </div>
  );
}
