import Link from "next/link";
import { Button, PhaseBar } from "@/components/ui";
import type { SequenceTechniqueView } from "@/lib/results/sequenceView";
import shared from "../sections/sections.module.css";
import styles from "./sequence.module.css";

type Props = {
  techniques: SequenceTechniqueView[];
  seekable: (t: SequenceTechniqueView) => number | null;
  onSeek: (sec: number) => void;
};

export function TechniqueList({ techniques, seekable, onSeek }: Props) {
  if (techniques.length === 0) return null;
  return (
    <ol className={styles.list} aria-label="Techniques">
      {techniques.map((t) => {
        const sec = seekable(t);
        return (
          <li key={t.number} className={styles.item}>
            <div className={styles.head}>
              <h3 className={shared.subtitle}>{`${t.number}. ${t.emoji ? `${t.emoji} ` : ""}${t.name}`}</h3>
              <span className={styles.itemScore}>{t.score}</span>
            </div>
            <p className={shared.muted}>
              <span>{t.quality}</span>
              {" · "}
              <span>{`${t.startTime} – ${t.endTime}`}</span>
            </p>
            <p className={shared.text}>{t.keyObservation}</p>
            <p className={shared.text}>{t.improvement}</p>
            <div className={styles.phases}>
              {t.phases.map((p) => (
                <PhaseBar key={p.name} name={p.name} score={p.score} />
              ))}
            </div>
            <div className={styles.actions}>
              {sec !== null ? (
                <Button variant="secondary" onClick={() => onSeek(sec)}>
                  Show me <span className={shared.srOnly}>{t.name}</span>
                </Button>
              ) : null}
              <Link className={styles.link} href={`/analyze?technique=${encodeURIComponent(t.techniqueId)}`}>
                Analyse this on its own<span className={shared.srOnly}>{`: ${t.name}`}</span>
              </Link>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
