import { DrillsView } from "./DrillsView";
import styles from "./drills.module.css";

type Props = { searchParams: Promise<{ technique?: string | string[] }> };

export default async function DrillsPage({ searchParams }: Props) {
  const { technique } = await searchParams;
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Drills</h1>
      <DrillsView technique={Array.isArray(technique) ? technique[0] : technique} />
    </main>
  );
}
