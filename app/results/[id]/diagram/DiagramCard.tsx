import type { DiagramCard as Card } from "@/lib/coach/sendDiagram";
import styles from "./diagram.module.css";

export function DiagramCard({ card }: { card: Card }) {
  return (
    <div className={styles.card}>
      <h3 className={styles.title}>{card.title}</h3>
      <ul className={styles.checkpoints}>
        {card.checkpoints.map((c) => (
          <li key={c.label} className={styles.checkpoint}>
            <div className={styles.head}>
              <span>{c.label}</span>
              <span>{c.score}</span>
            </div>
            <p className={styles.line}>Pro: {c.proTechnique}</p>
            <p className={styles.line}>Focus: {c.playerFocus}</p>
          </li>
        ))}
      </ul>
      <p className={styles.key}>{card.keyDifference}</p>
      <p className={styles.line}>Feel: {card.visualCue}</p>
    </div>
  );
}
