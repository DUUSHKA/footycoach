import Link from "next/link";
import { Card, TrendLine } from "@/components/ui";
import { absoluteDay } from "@/lib/progress/dates";
import { signed } from "@/lib/progress/labels";
import type { TechniqueStats } from "@/lib/progress/stats";
import type { TrendSeries } from "@/lib/progress/trend";
import { techniqueName } from "./names";
import styles from "./progress.module.css";

function Trend({ trend }: { trend: TrendSeries }) {
  const name = techniqueName(trend.techniqueId);
  return (
    <Card>
      <h2 className={styles.blockTitle}>{name}</h2>
      <p className={styles.trendNote}>{`One-rep scores, last ${trend.points.length} sessions`}</p>
      <TrendLine
        title={`${name} scores`}
        points={trend.points.map((p) => ({ label: absoluteDay(p.at), value: p.score }))}
      />
    </Card>
  );
}

export function ScoresTab({ stats, trend }: { stats: Map<string, TechniqueStats>; trend: TrendSeries | null }) {
  const rows = [...stats.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return (
    <div className={styles.stack}>
      {trend ? <Trend trend={trend} /> : null}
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
    </div>
  );
}
