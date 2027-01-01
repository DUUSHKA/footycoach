import styles from "./ScoreDisplay.module.css";

type ScoreDisplayProps = {
  score: number;
  label?: string;
  delta?: number;
  /** Small text after the change, e.g. "since last time"; hidden when there is no change to explain. */
  deltaNote?: string;
  confidence?: number;
  /** "hero" for the one main score of a result screen. */
  size?: "normal" | "hero";
};

function formatDelta(d: number): string {
  if (d > 0) return `+${d}`;
  if (d < 0) return `-${Math.abs(d)}`;
  return "±0";
}

export function ScoreDisplay({ score, label, delta, deltaNote, confidence, size = "normal" }: ScoreDisplayProps) {
  const roundedDelta = delta === undefined ? undefined : Math.round(delta);
  const deltaClass =
    !roundedDelta ? styles.deltaFlat : roundedDelta > 0 ? styles.deltaUp : styles.deltaDown;
  return (
    <div className={styles.root}>
      {label ? <div className={styles.label}>{label}</div> : null}
      <div className={styles.row}>
        <span className={size === "hero" ? `${styles.score} ${styles.hero}` : styles.score}>{Math.round(score)}</span>
        {roundedDelta !== undefined ? (
          <span className={`${styles.delta} ${deltaClass}`}>{formatDelta(roundedDelta)}</span>
        ) : null}
        {roundedDelta !== undefined && deltaNote ? <span className={styles.note}>{deltaNote}</span> : null}
      </div>
      {confidence !== undefined ? (
        <div className={styles.confidence}>{`${Math.round(confidence)}% confidence`}</div>
      ) : null}
    </div>
  );
}
