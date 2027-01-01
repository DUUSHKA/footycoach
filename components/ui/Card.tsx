import styles from "./Card.module.css";

export function Card({ tone = "plain", children }: { tone?: "plain" | "emphasis"; children: React.ReactNode }) {
  return <div className={tone === "emphasis" ? `${styles.card} ${styles.emphasis}` : styles.card}>{children}</div>;
}
