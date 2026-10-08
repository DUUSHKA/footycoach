import { Section } from "@/components/ui";
import type { ResultsView } from "@/lib/results/view";
import styles from "./sections.module.css";

function Block({ title, text }: { title: string; text?: string }) {
  if (!text) return null;
  return (
    <div>
      <h3 className={styles.subtitle}>{title}</h3>
      <p className={styles.text}>{text}</p>
    </div>
  );
}

export function DrillPath({ view }: { view: ResultsView }) {
  const { drill } = view;
  return (
    <Section title="Drill and path to 90+">
      <div className={styles.stack}>
        {drill ? (
          <div>
            <h3 className={styles.subtitle}>{drill.name}</h3>
            <p className={styles.text}>{drill.description}</p>
            <p className={styles.muted}>{drill.reps}</p>
          </div>
        ) : null}
        <Block title="What would make this 90+" text={view.whatWouldMake90} />
        <Block title="Next step" text={view.nextStep} />
        <Block title="Tip for you" text={view.personalizedTip} />
      </div>
    </Section>
  );
}
