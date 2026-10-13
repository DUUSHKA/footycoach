import Link from "next/link";
import type { TechniqueStats } from "@/lib/progress/stats";
import { techniqueName } from "./names";
import styles from "./progress.module.css";

const signed = (n: number | null) => (n === null ? "–" : n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : "±0");

export function ScoresTab({ stats }: { stats: Map<string, TechniqueStats> }) {
  const rows = [...stats.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Technique</th>
            <th scope="col">Best</th>
            <th scope="col">Latest</th>
            <th scope="col">Average</th>
            <th scope="col">Trend</th>
            <th scope="col">Sessions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.techniqueId}>
              <th scope="row">
                <Link href={`/technique/${s.techniqueId}`} className={styles.link}>
                  {techniqueName(s.techniqueId)}
                </Link>
              </th>
              <td>{s.best}</td>
              <td>{s.latest}</td>
              <td>{s.avg}</td>
              <td>{signed(s.trend)}</td>
              <td>{s.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
