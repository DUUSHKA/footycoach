import { PhaseBar, Section } from "@/components/ui";
import type { Detail } from "@/lib/results/view";
import styles from "./sections.module.css";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Props = { phases: { name: string; score: number }[]; detail?: Detail };

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className={styles.rows}>
      {rows.map(([label, value]) => (
        <div key={label} className={styles.row}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PhaseTiming({ phases, detail }: Props) {
  if (!detail) {
    if (phases.length === 0) return null;
    return (
      <Section title="Phase scores">
        <div className={styles.stack}>
          {phases.map((p) => (
            <PhaseBar key={p.name} name={p.name} score={p.score} />
          ))}
        </div>
      </Section>
    );
  }
  const { timing, ballContact: bc, spaceAwareness: sa } = detail;
  return (
    <Section title="Phase scores, timing and contact">
      <div className={styles.stack}>
        {phases.map((p) => (
          <PhaseBar key={p.name} name={p.name} score={p.score} />
        ))}
        <div className={styles.item}>
          <h3 className={styles.subtitle}>Timing</h3>
          <Rows rows={[["Score", String(timing.score)]]} />
          <p className={styles.text}>{timing.observation}</p>
          <p className={styles.muted}>{timing.tip}</p>
        </div>
        <div className={styles.item}>
          <h3 className={styles.subtitle}>Ball contact</h3>
          <Rows
            rows={[
              ["Score", String(bc.score)],
              ["Zone", bc.zone],
              ["Surface", bc.surface],
              ["Quality", cap(bc.quality)],
            ]}
          />
          <p className={styles.text}>{bc.feedback}</p>
        </div>
        {sa ? (
          <div className={styles.item}>
            <h3 className={styles.subtitle}>Space awareness</h3>
            <Rows
              rows={[
                ["Head position", cap(sa.headPosition)],
                ["Score", String(sa.score)],
              ]}
            />
            <p className={styles.text}>{sa.observation}</p>
            <p className={styles.muted}>{sa.tip}</p>
          </div>
        ) : null}
      </div>
    </Section>
  );
}
