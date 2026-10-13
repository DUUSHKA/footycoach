import { BADGES } from "@/lib/progress/badges";
import { dayLabel } from "@/lib/progress/dates";
import { TIER_LABELS } from "@/lib/progress/labels";
import { skillTier, type TechniqueStats } from "@/lib/progress/stats";
import type { BadgeRecord } from "@/lib/store/types";
import { Block } from "./Block";
import { techniqueName } from "./names";
import styles from "./progress.module.css";

type Props = { badges: BadgeRecord[]; stats: Map<string, TechniqueStats>; now: Date };

function earnedText(iso: string, now: Date) {
  const label = dayLabel(iso, now);
  return `Earned ${label === "Today" || label === "Yesterday" ? label.toLowerCase() : label}`;
}

export function BadgesTab({ badges, stats, now }: Props) {
  const earned = new Map(badges.map((b) => [b.badgeId, b.earnedAt]));
  const tiers = [...stats.values()]
    .flatMap((s) => {
      const tier = skillTier(s.best);
      return tier ? [{ id: s.techniqueId, name: techniqueName(s.techniqueId), tier }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className={styles.stack}>
      <ul aria-label="Badges" className={styles.badges}>
        {BADGES.map((b) => {
          const at = earned.get(b.id);
          return (
            <li key={b.id} data-earned={at ? "true" : "false"} className={styles.badge}>
              <span className={styles.badgeName}>{b.name}</span>
              <span className={styles.badgeDesc}>{b.description}</span>
              <span className={at ? styles.earned : styles.muted}>{at ? earnedText(at, now) : "Not earned yet"}</span>
            </li>
          );
        })}
      </ul>
      <Block title="Technique tiers">
        <ul aria-label="Technique tiers" className={styles.list}>
          {tiers.map((t) => (
            <li key={t.id}>{`${t.name} · ${TIER_LABELS[t.tier]}`}</li>
          ))}
        </ul>
      </Block>
    </div>
  );
}
