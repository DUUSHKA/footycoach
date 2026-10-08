import type { Landmark } from "@/lib/measure/pose/math";

// Pixel-space standing pose, 33 landmarks, all visible. Overrides replace by index.
export function pose(over: Record<number, Partial<Landmark>> = {}, vis = 0.9): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 100, y: 100, visibility: vis }));
  const set = (i: number, x: number, y: number) => (lm[i] = { x, y, visibility: vis });
  set(0, 100, 40);
  set(11, 80, 80); set(12, 120, 80);
  set(15, 70, 120); set(16, 130, 120);
  set(23, 85, 160); set(24, 115, 160);
  set(25, 85, 220); set(26, 115, 220);
  set(27, 85, 280); set(28, 115, 280);
  set(31, 85, 290); set(32, 115, 290);
  for (const [k, v] of Object.entries(over)) lm[Number(k)] = { ...lm[Number(k)], ...v };
  return lm;
}
