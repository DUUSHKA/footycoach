import { Section } from "@/components/ui";
import type { ResultsView } from "@/lib/results/view";
import styles from "./sections.module.css";

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className={styles.stack}>
      <h3 className={styles.subtitle}>{title}</h3>
      <ul className={styles.list}>
        {items.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </div>
  );
}

export function AllFixes({ view, proName }: { view: ResultsView; proName?: string }) {
  if (view.status === "legacy") {
    if (view.strengths.length === 0) return null;
    return (
      <Section title="Strengths">
        <List title="What you did well" items={view.strengths} />
      </Section>
    );
  }
  return (
    <Section title="All fixes and strengths">
      <div className={styles.stack}>
        {view.fixes.length > 0 ? (
          <div className={styles.stack}>
            <h3 className={styles.subtitle}>Fixes</h3>
            {view.fixes.map((f, i) => (
              <div key={i}>
                <p className={styles.muted}>{f.phase}</p>
                <p className={styles.text}>{f.issue}</p>
                <p className={styles.text}>{f.fix}</p>
                <p className={styles.muted}>{f.proComparison}</p>
              </div>
            ))}
          </div>
        ) : null}
        <List title="What you did well" items={view.strengths} />
        <List title="Like the pros" items={view.proSimilarities} />
        <List title={`Differences from ${proName ?? "the pro"}`} items={view.detail?.keyDeltas ?? []} />
      </div>
    </Section>
  );
}
