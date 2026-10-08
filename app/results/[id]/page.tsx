import { ResultsView } from "./ResultsView";
import styles from "./results.module.css";

type Props = { params: Promise<{ id: string }> };

export default async function ResultsPage({ params }: Props) {
  const { id } = await params;
  return (
    <main className={styles.page}>
      <ResultsView id={id} />
    </main>
  );
}
