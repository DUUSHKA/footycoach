import { ProgressView } from "./ProgressView";
import styles from "./progress.module.css";

export default function ProgressPage() {
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Progress</h1>
      <ProgressView />
    </main>
  );
}
