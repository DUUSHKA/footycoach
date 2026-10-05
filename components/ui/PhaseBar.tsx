import styles from "./PhaseBar.module.css";

export function PhaseBar({ name, score }: { name: string; score: number }) {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <span className={styles.name}>{name}</span>
        <span className={styles.value}>{clamped}</span>
      </div>
      <div className={styles.track}>
        <div className={styles.fill} style={{ "--value": `${clamped}%` } as React.CSSProperties} />
      </div>
    </div>
  );
}
