import { PhaseBar, Section } from "@/components/ui";
import styles from "./sections.module.css";

export function PhaseScores({ phases }: { phases: { name: string; score: number }[] }) {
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
