"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { techniqueIndex } from "@/content/client";
import { CategoryIdSchema, type CategoryId } from "@/content/schema";
import { CATEGORY_LABELS, TIER_LABELS } from "@/lib/progress/labels";
import { skillTier, type TechniqueStats } from "@/lib/progress/stats";
import styles from "./train.module.css";

const CATEGORIES = CategoryIdSchema.options;

function Summary({ stats }: { stats: TechniqueStats | undefined }) {
  if (!stats) return <span className={styles.muted}>Not tried yet</span>;
  const tier = skillTier(stats.best);
  return <span className={styles.best}>{`Best ${stats.best}${tier ? ` · ${TIER_LABELS[tier]}` : ""}`}</span>;
}

export function CategoryTabs({ stats }: { stats: Map<string, TechniqueStats> }) {
  const [active, setActive] = useState<CategoryId>("shooting");
  const baseId = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + CATEGORIES.length) % CATEGORIES.length;
    setActive(CATEGORIES[next]);
    tabs.current[next]?.focus();
  };

  const items = techniqueIndex.filter((t) => t.category === active);
  return (
    <div className={styles.tabsWrap}>
      <div role="tablist" aria-label="Categories" className={styles.tablist}>
        {CATEGORIES.map((cat, i) => (
          <button
            key={cat}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${cat}`}
            aria-selected={cat === active}
            aria-controls={`${baseId}-panel`}
            tabIndex={cat === active ? 0 : -1}
            className={styles.tab}
            onClick={() => setActive(cat)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${active}`}>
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
      </div>
    </div>
  );
}
