"use client";

import Link from "next/link";
import { useState } from "react";
import { techniqueIndex } from "@/content/client";
import { CategoryIdSchema, type CategoryId } from "@/content/schema";
import { Tabs } from "@/components/ui";
import { CATEGORY_LABELS, TIER_LABELS } from "@/lib/progress/labels";
import { skillTier, type TechniqueStats } from "@/lib/progress/stats";
import styles from "./train.module.css";

const TABS = CategoryIdSchema.options.map((id) => ({ id, label: CATEGORY_LABELS[id] }));

function Summary({ stats }: { stats: TechniqueStats | undefined }) {
  if (!stats) return <span className={styles.muted}>Not tried yet</span>;
  const tier = skillTier(stats.best);
  return <span className={styles.best}>{`Best ${stats.best}${tier ? ` · ${TIER_LABELS[tier]}` : ""}`}</span>;
}

export function CategoryTabs({ stats }: { stats: Map<string, TechniqueStats> }) {
  const [active, setActive] = useState<CategoryId>("shooting");
  const items = techniqueIndex.filter((t) => t.category === active);
  return (
    <Tabs label="Categories" tabs={TABS} active={active} onChange={setActive}>
      <ul className={styles.list}>
        {items.map((t) => (
          <li key={t.id}>
            <Link href={`/technique/${t.id}`} className={styles.item}>
              <span className={styles.name}>{t.name}</span>
              <span className={styles.meta}>
                <span>{t.difficulty}</span>
                <Summary stats={stats.get(t.id)} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Tabs>
  );
}
