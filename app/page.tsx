import { TrainHub } from "./_train/TrainHub";
import styles from "./_train/train.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>FootyCoach</h1>
      <TrainHub />
    </main>
  );
}
