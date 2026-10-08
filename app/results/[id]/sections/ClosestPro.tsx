import type { ProLine } from "../useResultsData";
import styles from "./sections.module.css";

export function ClosestPro({ pro }: { pro: ProLine }) {
  return (
    <p className={styles.pro}>
      Closest to {pro.name}
      <span className={styles.style}> · {pro.style}</span>
    </p>
  );
}
