import { Card, PhaseBar, ScoreDisplay } from "@/components/ui";
import { type Details } from "@/lib/progress/compare";
import { signed } from "@/lib/progress/labels";
import styles from "./compare.module.css";

const DASH = "–";

function Delta({ value }: { value?: number }) {
  const tone = !value ? styles.flat : value > 0 ? styles.up : styles.down;
  return <span className={`${styles.delta} ${tone}`}>{value === undefined ? DASH : signed(value)}</span>;
}

function ScoreRow({ label, a, b, delta }: { label: string; a: number; b: number; delta: number }) {
  return (
    <section aria-label={label}>
      <Card>
        <h2 className={styles.rowTitle}>{label}</h2>
        <div className={styles.scores}>
          <ScoreDisplay score={a} label="Session A" />
          <ScoreDisplay score={b} label="Session B" />
          <p className={styles.change}>
            Change
            <Delta value={delta} />
          </p>
        </div>
      </Card>
    </section>
  );
}

function Bar({ name, score, tone }: { name: string; score?: number; tone?: "muted" }) {
  if (score !== undefined) return <PhaseBar name={name} score={score} inline tone={tone} />;
  return (
    <p className={styles.noBar}>
      {name}
      <span>{DASH}</span>
    </p>
  );
}

function TextPair({ title, items }: { title: string; items: [string[], string[]] }) {
  if (!items[0].length && !items[1].length) return null;
  return (
    <section aria-label={title}>
      <h2 className={styles.rowTitle}>{title}</h2>
      <div className={styles.texts}>
        {items.map((list, i) => {
          const session = i === 0 ? "Session A" : "Session B";
          return (
            <div key={session}>
              <p className={styles.fieldLabel}>{session}</p>
              <ul className={styles.list} aria-label={session}>
                {list.length ? list.map((t) => <li key={t}>{t}</li>) : <li className={styles.muted}>{DASH}</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Differences({ d, a, b }: { d: Details; a: number; b: number }) {
  const nextSteps = d.nextSteps.map((s) => (s ? [s] : [])) as [string[], string[]];
  return (
    <>
      <ScoreRow label={d.consistency ? "Session score" : "Score"} a={a} b={b} delta={d.delta} />
      {d.consistency ? (
        <ScoreRow label="Consistency score" a={d.consistency.a} b={d.consistency.b} delta={d.consistency.delta} />
      ) : null}
      {d.phases.length ? (
        <section aria-label="Phases">
          <h2 className={styles.rowTitle}>Phases</h2>
          <div className={styles.phases}>
            {d.phases.map((p) => (
              <div key={p.name} className={styles.phase} role="group" aria-label={p.name}>
                <div className={styles.phaseHead}>
                  <span>{p.name}</span>
                  <Delta value={p.delta} />
                </div>
                <Bar name="A" score={p.a} tone="muted" />
                <Bar name="B" score={p.b} />
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <TextPair title="Strengths" items={d.strengths} />
      <TextPair title="Next steps" items={nextSteps} />
    </>
  );
}
