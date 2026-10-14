import { Card, Section } from "@/components/ui";
import type { TransitionView } from "@/lib/results/sequenceView";
import shared from "../sections/sections.module.css";
import styles from "./sequence.module.css";

export function Transitions({ transitions }: { transitions: TransitionView[] }) {
  if (transitions.length === 0) return null;
  return (
    <Card>
      <div className={shared.stack}>
        <h2 className={shared.title}>Transitions</h2>
        <ol className={styles.list} aria-label="Transitions">
          {transitions.map((t, i) => (
            <li key={i} className={styles.item}>
              <div className={styles.head}>
                <h3 className={shared.subtitle}>{`${t.from} → ${t.to}`}</h3>
                <span className={styles.itemScore}>{t.score}</span>
              </div>
              <p className={shared.muted}>{t.quality}</p>
              <p className={shared.text}>{t.observation}</p>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className={shared.stack}>
      <h3 className={shared.subtitle}>{title}</h3>
      <ul className={shared.list}>
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function StrengthsImprove({ strengths, improvements }: { strengths: string[]; improvements: string[] }) {
  if (strengths.length === 0 && improvements.length === 0) return null;
  return (
    <Section title="Strengths and what to improve">
      <div className={shared.stack}>
        <Points title="Strengths" items={strengths} />
        <Points title="What to improve" items={improvements} />
      </div>
    </Section>
  );
}
