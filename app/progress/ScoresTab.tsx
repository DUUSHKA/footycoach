import Link from "next/link";
import { signed } from "@/lib/progress/labels";
import type { TechniqueStats } from "@/lib/progress/stats";
import { techniqueName } from "./names";
import styles from "./progress.module.css";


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
              <td>{s.trend === null ? "–" : signed(s.trend)}</td>
              <td>{s.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
