import { Button, Section } from "@/components/ui";
import type { Cue } from "@/lib/results/view";
import styles from "./sections.module.css";

type Props = { cues: Cue[]; seekable: (timestamp: string) => number | null; onSeek: (sec: number) => void };

export function ReplayMoments({ cues, seekable, onSeek }: Props) {
  if (cues.length === 0) return null;
  return (
    <Section title="Replay moments">
      <div className={styles.stack}>
        {cues.map((c, i) => {
          const sec = seekable(c.timestamp);
          return (
            <div key={i} className={styles.item}>
              <p className={styles.muted}>{c.timestamp}</p>
              <h3 className={styles.subtitle}>{c.label}</h3>
              <p className={styles.text}>{c.observation}</p>
              <p className={styles.text}>{c.tip}</p>
              {sec !== null ? (
                <div className={styles.actions}>
                  <Button variant="secondary" onClick={() => onSeek(sec)}>
                    Show me{" "}
                    <span className={styles.srOnly}>{c.timestamp}</span>
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Section>
  );
}
