import { AnalyzeFlow } from "./AnalyzeFlow";
import styles from "./AnalyzeFlow.module.css";

type Props = {
  searchParams: Promise<{
    technique?: string | string[];
    mode?: string | string[];
  }>;
};

export default async function AnalyzePage({ searchParams }: Props) {
  const { technique, mode } = await searchParams;
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Analyse a clip</h1>
      <AnalyzeFlow
        initialTechnique={typeof technique === "string" ? technique : undefined}
        initialMode={mode === "consistency" || mode === "sequence" || mode === "shot" ? mode : "single"}
      />
    </main>
  );
}
