import type { Measurements } from "../types";
import { angleAt, armSpread, headTilt, isTracked, torsoLean, twist, type Landmark } from "./math";

type Frame = Landmark[] | null;
// wrists, knees, ankles, feet
const MOVE_LMS = [15, 16, 25, 26, 27, 28, 31, 32];

const tracked = (f: Frame): f is Landmark[] => isTracked(f);

/** Index (>=1) of the frame with the largest limb displacement vs the previous frame; both must be tracked. */
export function actionFrameIndex(frames: Frame[]): number | null {
  let best: number | null = null;
  let max = -1;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    if (!tracked(a) || !tracked(b)) continue;
    let d = 0;
    for (const k of MOVE_LMS) d += Math.hypot(b[k].x - a[k].x, b[k].y - a[k].y);
    if (d > max) {
      max = d;
      best = i;
    }
  }
  return best;
}

export function summarize(frames: Frame[], times: number[]): Measurements | null {
  const framesTracked = frames.filter(tracked).length;
  if (framesTracked < 4) return null;
  const idx = actionFrameIndex(frames);
  if (idx === null) return null;
  const action = frames[idx] as Landmark[];
  const before = frames.slice(0, idx).reverse().find(tracked);
  const after = frames.slice(idx + 1).find(tracked);
  return {
    actionTimeSec: Math.round(times[idx] * 10) / 10,
    torsoLeanSetup: before ? torsoLean(before) : null,
    torsoLeanAction: torsoLean(action),
    torsoLeanFollow: after ? torsoLean(after) : null,
    leftKneeAction: angleAt(action[23], action[25], action[27]),
    rightKneeAction: angleAt(action[24], action[26], action[28]),
    twistAction: twist(action),
    armSpreadAction: armSpread(action),
    headTiltAction: headTilt(action),
    framesTracked,
    framesTotal: frames.length,
  };
}
