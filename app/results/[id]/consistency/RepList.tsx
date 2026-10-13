import { Button } from "@/components/ui";
import type { RepView } from "@/lib/results/consistencyView";
import shared from "../sections/sections.module.css";
import styles from "./consistency.module.css";

type Props = { reps: RepView[]; seekable: (timestamp: string) => number | null; onSeek: (sec: number) => void };

export function RepList({ reps, seekable, onSeek }: Props) {
  if (reps.length === 0) return null;
  return (
    <ol className={styles.reps} aria-label="Reps">
      {reps.map((rep, i) => {
        const sec = seekable(rep.startTime);
        return (
          <li key={`${rep.number}-${i}`} className={styles.rep}>
            <div className={styles.repHead}>
              <h3 className={shared.subtitle}>
                {`Rep ${rep.number}`}
                {rep.tag ? (
                  <>
                    {" "}
                    <span className={rep.tag === "Best" ? styles.best : styles.weakest}>{rep.tag}</span>
                  </>
                ) : null}
              </h3>
              <span className={styles.repScore}>{rep.score}</span>
            </div>
            <p className={shared.muted}>
              <span>{rep.quality}</span>
              {" · "}
              <span>{`${rep.startTime}–${rep.endTime}`}</span>
            </p>
            <p className={shared.text}>{rep.keyObservation}</p>
            {sec !== null ? (
              <div>
                <Button variant="secondary" onClick={() => onSeek(sec)}>
                  Show me <span className={shared.srOnly}>{`rep ${rep.number}`}</span>
                </Button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
