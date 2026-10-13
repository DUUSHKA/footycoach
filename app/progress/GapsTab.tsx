import Link from "next/link";
import { techniqueIndex } from "@/content/client";
import { weakest } from "@/lib/progress/gaps";
import { untrained, weakPhases, type TechniqueStats } from "@/lib/progress/stats";
import type { AnalysisRecord } from "@/lib/store/types";
import { Block } from "./Block";
import { techniqueName } from "./names";
import styles from "./progress.module.css";

type Props = { records: AnalysisRecord[]; stats: Map<string, TechniqueStats> };

export function GapsTab({ records, stats }: Props) {
  const weak = weakest(stats, techniqueIndex);
  const phases = weakPhases(records);
  const todo = untrained(stats, techniqueIndex);

  return (
    <div className={styles.stack}>
      <Block title="Weakest techniques">
        <ul className={styles.list}>
          {weak.map((w) => (
            <li key={w.techniqueId} className={styles.gap}>
              <span className={styles.gapHead}>
                <Link href={`/technique/${w.techniqueId}`} className={styles.link}>
                  {techniqueName(w.techniqueId)}
                </Link>
                <span>{`Best ${w.best}`}</span>
              </span>
              {w.drills.length ? <span className={styles.muted}>{w.drills.map((d) => d.name).join(" · ")}</span> : null}
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Weakest phases">
        {phases.length === 0 ? (
          <p className={styles.muted}>No phase averages under 70.</p>
        ) : (
          <ul className={styles.list}>
            {phases.map((p) => (
              <li key={`${p.techniqueId}-${p.phase}`}>{`${techniqueName(p.techniqueId)} · ${p.phase} · ${p.avg}`}</li>
            ))}
          </ul>
        )}
      </Block>
      <Block title="Not tried yet">
        {todo.length === 0 ? (
          <p className={styles.muted}>You have tried every technique.</p>
        ) : (
          <ul className={styles.list}>
            {todo.map((t) => (
              <li key={t.id}>
                <Link href={`/technique/${t.id}`} className={styles.link}>
                  {t.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}
