import { Card, Section } from "@/components/ui";
import type { ConsistencyView } from "@/lib/results/consistencyView";
import styles from "../sections/sections.module.css";

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className={styles.stack}>
      <h3 className={styles.subtitle}>{title}</h3>
      <ul className={styles.list}>
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function VariesSolid({ varies, solid }: { varies: string[]; solid: string[] }) {
  if (varies.length === 0 && solid.length === 0) return null;
  return (
    <Section title="What varies and what stays solid">
      <div className={styles.stack}>
        <Points title="What varies" items={varies} />
        <Points title="What stays solid" items={solid} />
      </div>
    </Section>
  );
}

/** In plain view, right under the fix it trains. */
export function DrillCard({ drill, nextStep }: { drill: ConsistencyView["drill"]; nextStep: string }) {
  return (
    <Card>
      <div className={styles.stack}>
        <h2 className={styles.title}>Practise this</h2>
        <div>
          <h3 className={styles.subtitle}>{drill.name}</h3>
          <p className={styles.text}>{drill.description}</p>
          <p className={styles.muted}>{drill.reps}</p>
        </div>
        {nextStep ? (
          <div>
            <h3 className={styles.subtitle}>Next session</h3>
            <p className={styles.text}>{nextStep}</p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
