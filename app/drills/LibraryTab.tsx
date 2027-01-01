"use client";

import { useMemo, useState } from "react";
import { drills } from "@/content/drills";
import { CategoryIdSchema, type CategoryId } from "@/content/schema";
import { Tabs } from "@/components/ui";
import { DIFFICULTIES, filterDrills, type Difficulty } from "@/lib/drills/library";
import { CATEGORY_LABELS } from "@/lib/progress/labels";
import { useDrillCompletions } from "@/lib/store/hooks";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE } from "@/lib/store/useStoreP";
import { DrillCard } from "./DrillCard";
import styles from "./drills.module.css";

const CATEGORIES = CategoryIdSchema.options.map((id) => ({ id, label: CATEGORY_LABELS[id] }));
const FILTERS = ["All", ...DIFFICULTIES] as const;
type Filter = (typeof FILTERS)[number];

export function LibraryTab({
  storeP,
  now,
  initialCategory,
}: {
  storeP?: Promise<Store>;
  now?: Date;
  initialCategory?: CategoryId;
}) {
  const [category, setCategory] = useState<CategoryId>(initialCategory ?? CATEGORIES[0].id);
  const [filter, setFilter] = useState<Filter>("All");
  const { items, loading, failed, toggleToday, logError } = useDrillCompletions(storeP);
  const shown = useMemo(
    () => filterDrills(drills, { category, difficulty: filter === "All" ? undefined : (filter as Difficulty) }),
    [category, filter],
  );

  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (loading) return null;
  return (
    <Tabs label="Drill categories" tabs={CATEGORIES} active={category} onChange={setCategory}>
      <div className={styles.stack}>
        <div className={styles.filterRow}>
          <p role="status" className={styles.muted}>{`${shown.length} ${shown.length === 1 ? "drill" : "drills"}`}</p>
          <label className={styles.filter}>
            Difficulty
            <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              {FILTERS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
        </div>
        {shown.length === 0 ? <p className={styles.muted}>No drills match this filter.</p> : null}
        <ul className={styles.list}>
          {shown.map((d) => (
            <li key={d.id}>
              <DrillCard drill={d} completions={items} now={now} onToggle={toggleToday} onError={logError} />
            </li>
          ))}
        </ul>
      </div>
    </Tabs>
  );
}
