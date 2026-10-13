import { TechniqueView } from "./TechniqueView";
import styles from "./technique.module.css";

type Props = { params: Promise<{ id: string }> };

export default async function TechniquePage({ params }: Props) {
  const { id } = await params;
  return (
    <main className={styles.page}>
      <TechniqueView id={id} />
    </main>
  );
}
