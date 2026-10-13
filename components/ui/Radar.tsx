import styles from "./Radar.module.css";

/** `note` replaces the number in the text alternative (e.g. "not trained"). */
type Axis = { label: string; value: number; note?: string };

const C = 120;
const R = 90;
const RINGS = [25, 50, 75, 100];

/** Axis i points up for i = 0 and turns clockwise. */
function point(i: number, n: number, pct: number): [number, number] {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
  const r = (R * Math.min(100, Math.max(0, pct))) / 100;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

const fmt = (n: number) => n.toFixed(1);
const poly = (pts: [number, number][]) => pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ");

function anchor(x: number): "start" | "middle" | "end" {
  if (x > C + 1) return "start";
  if (x < C - 1) return "end";
  return "middle";
}

/** Radar chart of 0–100 values; the SVG is decorative and a visually hidden list carries the values. */
export function Radar({ title, axes }: { title: string; axes: Axis[] }) {
  const n = axes.length;
  return (
    <figure className={styles.root}>
      <svg viewBox="-70 -20 380 280" className={styles.svg} aria-hidden="true" focusable="false">
        {RINGS.map((ring) => (
          <polygon key={ring} data-ring={ring} className={styles.ring} points={poly(axes.map((_, i) => point(i, n, ring)))} />
        ))}
        {axes.map((axis, i) => {
          const [x, y] = point(i, n, 100);
          return <line key={axis.label} data-axis={axis.label} className={styles.axis} x1={C} y1={C} x2={x} y2={y} />;
        })}
        <polygon data-shape="" className={styles.shape} points={poly(axes.map((a, i) => point(i, n, a.value)))} />
        {axes.map((axis, i) => {
          const [x, y] = point(i, n, 118);
          return (
            <text key={axis.label} className={styles.label} x={x} y={y} textAnchor={anchor(x)} dominantBaseline="middle">
              {axis.label}
            </text>
          );
        })}
      </svg>
      <ul aria-label={title} className={styles.srOnly}>
        {axes.map((a) => (
          <li key={a.label}>{`${a.label}: ${a.note ?? Math.round(a.value)}`}</li>
        ))}
      </ul>
    </figure>
  );
}
