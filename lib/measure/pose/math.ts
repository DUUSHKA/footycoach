// Pure pose math. Landmarks are in PIXEL space (frames.ts scales normalized
// coordinates by canvas width/height), so angles are not skewed by aspect ratio.
export type Landmark = { x: number; y: number; visibility?: number };

const DEG = 180 / Math.PI;
const CORE = [11, 12, 23, 24, 25, 26, 27, 28];

const mid = (a: Landmark, b: Landmark): Landmark => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);

/** Angle at vertex b between rays b to a and b to c, whole degrees. null if a vector is under 1px. */
export function angleAt(a: Landmark, b: Landmark, c: Landmark): number | null {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const m1 = Math.hypot(v1.x, v1.y);
  const m2 = Math.hypot(v2.x, v2.y);
  if (m1 < 1 || m2 < 1) return null;
  const cos = (v1.x * v2.x + v1.y * v2.y) / (m1 * m2);
  return Math.round(Math.acos(Math.min(1, Math.max(-1, cos))) * DEG);
}

function leanFromVertical(lower: Landmark, upper: Landmark): number | null {
  const dx = upper.x - lower.x;
  const dy = upper.y - lower.y;
  if (Math.hypot(dx, dy) < 1) return null;
  return Math.round(Math.abs(Math.atan2(dx, -dy)) * DEG);
}

/** Hip-mid to shoulder-mid angle from vertical. */
export function torsoLean(lm: Landmark[]): number | null {
  return leanFromVertical(mid(lm[23], lm[24]), mid(lm[11], lm[12]));
}

/** Shoulder-mid to nose angle from vertical. */
export function headTilt(lm: Landmark[]): number | null {
  return leanFromVertical(mid(lm[11], lm[12]), lm[0]);
}

/** |shoulder-line angle - hip-line angle|, folded to at most 180. */
export function twist(lm: Landmark[]): number | null {
  const sh = Math.atan2(lm[12].y - lm[11].y, lm[12].x - lm[11].x);
  const hp = Math.atan2(lm[24].y - lm[23].y, lm[24].x - lm[23].x);
  let t = Math.abs(sh - hp) * DEG;
  if (t > 180) t = 360 - t;
  return Number.isFinite(t) ? Math.round(t) : null;
}

/** Mean wrist-to-shoulder-mid distance over shoulder width, 1 decimal. */
export function armSpread(lm: Landmark[]): number | null {
  const width = dist(lm[11], lm[12]);
  if (width <= 1) return null;
  const sm = mid(lm[11], lm[12]);
  const spread = (dist(lm[15], sm) + dist(lm[16], sm)) / 2;
  const v = Math.round((spread / width) * 10) / 10;
  return Number.isFinite(v) ? v : null;
}

/** Mean visibility of shoulders, hips, knees, ankles strictly above 0.5. */
export function isTracked(lm: Landmark[] | null): boolean {
  if (!lm) return false;
  const vis = CORE.map((i) => lm[i]?.visibility ?? 0);
  return vis.reduce((s, v) => s + v, 0) / CORE.length > 0.5;
}
