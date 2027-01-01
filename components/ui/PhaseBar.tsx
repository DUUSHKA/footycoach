import styles from "./PhaseBar.module.css";

type Props = {
  name: string;
  score: number;
  /** Written after the number, e.g. "%" when it is progress rather than a score. */
  unit?: string;
  /** Name, bar and number on one line, for comparing bars under a shared heading. */
  inline?: boolean;
  /** "muted" for the bar being compared against. */
  tone?: "accent" | "muted";
};

export function PhaseBar({ name, score, unit = "", inline, tone = "accent" }: Props) {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  return (
    <div className={inline ? `${styles.root} ${styles.inline}` : styles.root}>
      <div className={styles.header}>
        <span className={styles.name}>{name}</span>
        <span className={styles.value}>{`${clamped}${unit}`}</span>
      </div>
      <div className={styles.track}>
        <div className={tone === "muted" ? `${styles.fill} ${styles.muted}` : styles.fill} style={{ "--value": `${clamped}%` } as React.CSSProperties} />
      </div>
    </div>
  );
}
