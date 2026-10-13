import { CompareView } from "./CompareView";
import styles from "./compare.module.css";

type Param = string | string[] | undefined;
type Props = { searchParams: Promise<{ technique?: Param; mode?: Param; a?: Param; b?: Param }> };

const one = (v: Param) => (typeof v === "string" ? v : undefined);

export default async function ComparePage({ searchParams }: Props) {
  const { technique, mode, a, b } = await searchParams;
  return (
    <main className={styles.page}>
      <h1 className={styles.heading}>Compare</h1>
      <CompareView technique={one(technique)} mode={one(mode)} a={one(a)} b={one(b)} />
    </main>
  );
}
