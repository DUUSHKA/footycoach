import styles from "./TrendLine.module.css";

type Point = { label: string; value: number };

const W = 320;
const H = 136;
const PLOT = { left: 28, right: 300, top: 22, bottom: 108 };

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/** Round tens around the data, at least 20 apart, so a small change doesn't look like a big one. */
function domain(values: number[]): [number, number] {
  let lo = Math.floor(Math.min(...values) / 10) * 10;
  let hi = Math.ceil(Math.max(...values) / 10) * 10;
  if (hi - lo < 20) lo = Math.max(0, hi - 20);
  if (hi - lo < 20) hi = lo + 20;
  return [lo, hi];
}

/**
 * Scores over time, one evenly spaced point per session. The first and last values are labelled; the rest
 * show on hover. The SVG is decorative and a visually hidden list carries every value.
 */
export function TrendLine({ title, points }: { title: string; points: Point[] }) {
  const values = points.map((p) => clamp(p.value));
  const [lo, hi] = domain(values);
  const x = (i: number) => PLOT.left + 12 + (i * (PLOT.right - PLOT.left - 12)) / Math.max(1, points.length - 1);
  const y = (v: number) => PLOT.bottom - ((v - lo) / (hi - lo)) * (PLOT.bottom - PLOT.top);
  const last = points.length - 1;
  return (
    <figure className={styles.root}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} aria-hidden="true" focusable="false">
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line className={styles.grid} x1={PLOT.left} x2={W} y1={y(v)} y2={y(v)} />
            <text className={styles.tick} x={PLOT.left - 6} y={y(v)} textAnchor="end" dominantBaseline="middle">
              {v}
            </text>
          </g>
        ))}
        <polyline className={styles.line} points={values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />
        {points.map((p, i) => (
          <g key={i} className={styles.point} data-end={i === 0 || i === last ? "" : undefined}>
            <circle className={styles.hit} cx={x(i)} cy={y(values[i])} r={16} />
            <circle data-point="" className={styles.dot} cx={x(i)} cy={y(values[i])} r={4.5} />
            <text className={styles.value} x={x(i)} y={y(values[i]) - 11} textAnchor="middle">
              {Math.round(p.value)}
            </text>
          </g>
        ))}
        <text className={styles.tick} x={PLOT.left} y={H - 6}>
          {points[0]?.label}
        </text>
        <text className={styles.tick} x={W} y={H - 6} textAnchor="end">
          {points[last]?.label}
        </text>
      </svg>
      <ul aria-label={title} className={styles.srOnly}>
        {points.map((p, i) => (
          <li key={i}>{`${p.label}: ${Math.round(p.value)}`}</li>
        ))}
      </ul>
    </figure>
  );
}
