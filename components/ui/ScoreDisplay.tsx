import styles from "./ScoreDisplay.module.css";

type ScoreDisplayProps = {
  score: number;
  label?: string;
  delta?: number;
  confidence?: number;
};

function formatDelta(d: number): string {
  if (d > 0) return `+${d}`;
  if (d < 0) return `-${Math.abs(d)}`;
  return "±0";
}

export function ScoreDisplay({ score, label, delta, confidence }: ScoreDisplayProps) {
  const roundedDelta = delta === undefined ? undefined : Math.round(delta);
  const deltaClass =
    !roundedDelta ? styles.deltaFlat : roundedDelta > 0 ? styles.deltaUp : styles.deltaDown;
  return (
    <div className={styles.root}>
      {label ? <div className={styles.label}>{label}</div> : null}
      <div className={styles.row}>
        <span className={styles.score}>{Math.round(score)}</span>
        {roundedDelta !== undefined ? (
          <span className={`${styles.delta} ${deltaClass}`}>{formatDelta(roundedDelta)}</span>
        ) : null}
      </div>
      {confidence !== undefined ? (
        <div className={styles.confidence}>{`${Math.round(confidence)}% confidence`}</div>
      ) : null}
    </div>
  );
}
