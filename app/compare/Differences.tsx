import { PhaseBar, ScoreDisplay } from "@/components/ui";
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
    <section className={styles.scoreRow} aria-label={label}>
      <h3 className={styles.rowTitle}>{label}</h3>
      <div className={styles.pair}>
        <ScoreDisplay score={a} label="Session A" />
        <ScoreDisplay score={b} label="Session B" />
      </div>
      <p className={styles.change}>
        {"Change from A to B "}
        <Delta value={delta} />
      </p>
    </section>
  );
}

function TextPair({ title, items }: { title: string; items: [string[], string[]] }) {
  if (!items[0].length && !items[1].length) return null;
  return (
    <section aria-label={title}>
      <h3 className={styles.rowTitle}>{title}</h3>
      <div className={styles.pair}>
        {items.map((list, i) => (
          <ul key={i} className={styles.list}>
            {list.length ? list.map((t) => <li key={t}>{t}</li>) : <li className={styles.muted}>{DASH}</li>}
          </ul>
        ))}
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
          <h3 className={styles.rowTitle}>Phases</h3>
          {d.phases.map((p) => (
            <div key={p.name} className={styles.phase} role="group" aria-label={p.name}>
              <div className={styles.pair}>
                {[p.a, p.b].map((v, i) =>
                  v === undefined ? (
                    <span key={i} className={styles.muted}>
                      {DASH}
                    </span>
                  ) : (
                    <PhaseBar key={i} name={p.name} score={v} />
                  ),
                )}
              </div>
              <p className={styles.change}>
                {"Change "}
                <Delta value={p.delta} />
              </p>
            </div>
          ))}
        </section>
      ) : null}
      <TextPair title="Strengths" items={d.strengths} />
      <TextPair title="Next steps" items={nextSteps} />
    </>
  );
}
