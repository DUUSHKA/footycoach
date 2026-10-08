import { Section } from "@/components/ui";
import type { Row } from "@/lib/results/view";
import styles from "./sections.module.css";

export function Mechanics({ rows }: { rows: Row[] }) {
  return (
    <Section title="Measured body mechanics">
      <dl className={styles.rows}>
        {rows.map((r) => (
          <div key={r.label} className={styles.row}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
