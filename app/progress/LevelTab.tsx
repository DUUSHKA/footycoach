import { LevelSchema, type Level } from "@/content/schema";
import { PhaseBar } from "@/components/ui";
import { dayLabel } from "@/lib/progress/dates";
import { LEVEL_LABELS } from "@/lib/progress/labels";
import { levelProgress, techniqueLevel } from "@/lib/progress/level";
import type { TechniqueStats } from "@/lib/progress/stats";
import type { AnalysisRecord, Profile } from "@/lib/store/types";
import { Block } from "./Block";
import { techniqueName } from "./names";
import styles from "./progress.module.css";

type Props = {
  records: AnalysisRecord[];
  stats: Map<string, TechniqueStats>;
  profile: Profile | undefined;
  now: Date;
};

const rank = (l: Level) => LevelSchema.options.indexOf(l);

function LevelList({ items }: { items: { id: string; level: Level }[] }) {
  if (items.length === 0) return <p className={styles.muted}>Nothing yet.</p>;
  return (
    <ul className={styles.list}>
      {items.map((t) => (
        <li key={t.id}>{`${techniqueName(t.id)} · ${LEVEL_LABELS[t.level]}`}</li>
      ))}
    </ul>
  );
}

export function LevelTab({ records, stats, profile, now }: Props) {
  const current = profile?.level ?? "intermediate";
  const progress = levelProgress(records);
  const levels = [...stats.keys()].flatMap((id) => {
    const level = techniqueLevel(records, id);
    return level ? [{ id, level, diff: rank(level) - rank(current) }] : [];
  });
  const above = levels.filter((t) => t.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 3);
  const below = levels.filter((t) => t.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 3);
  const history = [...(profile?.levelHistory ?? [])].reverse();

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>{`Your level: ${LEVEL_LABELS[current]}`}</p>
      <Block title="Progress to the next level">
        {progress ? (
          <div className={styles.bars}>
            <p className={styles.muted}>How close you are to each target.</p>
            <PhaseBar name="Average 75 or higher" score={progress.avgProgress} unit="%" />
            <PhaseBar name="60% of sessions 78 or higher" score={progress.pctProgress} unit="%" />
            <PhaseBar name="Overall" score={progress.overall} unit="%" />
          </div>
        ) : (
          <p className={styles.muted}>Score 3 sessions to see your level progress.</p>
        )}
      </Block>
      <Block title="Above your level">
        <LevelList items={above} />
      </Block>
      <Block title="Needs work for your level">
        <LevelList items={below} />
      </Block>
      <Block title="Level history">
        {history.length === 0 ? (
          <p className={styles.muted}>No level changes yet.</p>
        ) : (
          <ul className={styles.list}>
            {history.map((h) => (
              <li key={h.at}>{`${LEVEL_LABELS[h.level]} · ${dayLabel(h.at, now)} · ${h.note}`}</li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}
