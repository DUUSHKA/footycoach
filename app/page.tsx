import Link from "next/link";
import { TrainHub } from "./_train/TrainHub";
import styles from "./_train/train.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.heading}>FootyCoach</h1>
        <Link href="/analyze" className={styles.analyse}>
          Analyse a clip
        </Link>
      </header>
      <TrainHub />
    </main>
  );
}
