"use client";

import Link from "next/link";
import { useMemo } from "react";
import { techniqueIndex } from "@/content/client";
import { drills } from "@/content/drills";
import { Section } from "@/components/ui";
import { REST_TEXT, weekStart, weeklyPlan, type PlanDay } from "@/lib/drills/plan";
import { dayKey } from "@/lib/progress/dates";
import { useDrillCompletions, useHistory, useProfile } from "@/lib/store/hooks";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE } from "@/lib/store/useStoreP";
import { DrillCard } from "./DrillCard";
import styles from "./drills.module.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "13–19 Oct 2026", "28 Oct–3 Nov 2026" or "29 Dec 2026–4 Jan 2027". */
function rangeLabel(start: Date): string {
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const part = (d: Date, month: boolean, year: boolean) =>
    `${d.getDate()}${month ? ` ${MONTHS[d.getMonth()]}` : ""}${year ? ` ${d.getFullYear()}` : ""}`;
  if (start.getFullYear() !== end.getFullYear()) return `${part(start, true, true)}–${part(end, true, true)}`;
  if (start.getMonth() !== end.getMonth()) return `${part(start, true, false)}–${part(end, true, true)}`;
  return `${part(start, false, false)}–${part(end, true, true)}`;
}

export function PlanTab({ storeP, now }: { storeP?: Promise<Store>; now?: Date }) {
  const history = useHistory(undefined, storeP);
  const prof = useProfile(storeP);
  const completions = useDrillCompletions(storeP);
  const today = now ?? new Date();
  const start = weekStart(today);
  const startKey = dayKey(start.toISOString());
  const plan = useMemo(
    () => weeklyPlan(history.items, drills, techniqueIndex, new Date(`${startKey}T00:00`), prof.profile),
    [history.items, prof.profile, startKey],
  );

  if (history.failed || prof.failed || completions.failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (history.loading || prof.loading || completions.loading) return null;
  const todayKey = dayKey(today.toISOString());
  const nameOf = (id?: string) => techniqueIndex.find((t) => t.id === id)?.name;

  const dayBody = (day: PlanDay) => {
    if (day.rest) return <p className={styles.muted}>{REST_TEXT}</p>;
    const focus = nameOf(day.techniqueId);
    return (
      <div className={styles.stack}>
        {focus ? (
          <p className={styles.trains}>
            <Link href={`/technique/${day.techniqueId}`} className={styles.link}>{`Focus: ${focus}`}</Link>
          </p>
        ) : null}
        {day.drills.length === 0 ? (
          <p className={styles.muted}>Free play — 30 minutes of the focus technique.</p>
        ) : (
          <ul className={styles.list}>
            {day.drills.map((d) => (
              <li key={d.id}>
                <DrillCard
                  drill={d}
                  completions={completions.items}
                  now={now}
                  onToggle={completions.toggleToday}
                  onError={completions.logError}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <div className={styles.stack}>
      <header>
        <h2 className={styles.cardTitle}>This week</h2>
        <p className={styles.muted}>{rangeLabel(start)}</p>
      </header>
      <ul className={styles.list}>
        {plan.map((day) => {
          const isToday = day.date === todayKey;
          return (
            <li key={day.date} aria-current={isToday ? "date" : undefined}>
              <Section
                title={day.weekday}
                meta={day.rest ? "Rest" : nameOf(day.techniqueId)}
                defaultOpen={isToday}
              >
                {dayBody(day)}
              </Section>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
