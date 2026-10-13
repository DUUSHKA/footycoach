import { ResultsView } from "./ResultsView";
import styles from "./results.module.css";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ badges?: string | string[] }> };

export default async function ResultsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { badges } = await searchParams;
  return (
    <main className={styles.page}>
      <ResultsView id={id} badges={typeof badges === "string" ? badges : undefined} />
    </main>
  );
}
