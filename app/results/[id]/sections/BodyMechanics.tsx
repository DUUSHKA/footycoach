import { Section } from "@/components/ui";
import type { Detail, Row } from "@/lib/results/view";
import styles from "./sections.module.css";

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className={styles.rows}>
      {rows.map((r) => (
        <div key={r.label} className={styles.row}>
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

type Props = { mechanics: Detail["bodyMechanics"]; measured?: Row[] };

export function BodyMechanics({ mechanics: m, measured }: Props) {
  const notes: [string, string][] = [
    ["Body lean", m.bodyLean],
    ["Hip rotation", m.hipRotation],
    ["Arm position", m.armPosition],
    ["Head position", m.headPosition],
  ];
  return (
    <Section title="Body mechanics">
      <div className={styles.stack}>
        {notes.map(([label, text]) => (
          <div key={label} className={styles.item}>
            <h3 className={styles.subtitle}>{label}</h3>
            <p className={styles.text}>{text}</p>
          </div>
        ))}
        {measured ? (
          <div className={styles.item}>
            <h3 className={styles.subtitle}>Measured</h3>
            <Rows rows={measured} />
          </div>
        ) : null}
      </div>
    </Section>
  );
}
