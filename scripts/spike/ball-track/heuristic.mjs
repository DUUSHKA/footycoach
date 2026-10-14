// Spike only (not app code). Plain ES module so mediapipe.html (browser) and the Node scripts share it.
//
// Input: one entry per sampled frame, in time order: { t, x, y, w, h, score }.
// x, y, w, h are the ball box (top-left corner, width, height) normalised to 0..1 of the frame;
// they are null (and score null) when no ball was found in that frame.
//
// Heuristic (documented in README.md):
// - Rest position: the median centre of the first REST_FRAMES detections.
// - Contact: the first detected frame whose centre is more than max(0.5 x ball width, 1% of the
//   frame width) from the rest position, and the next CONFIRM detections are too (rejects jitter).
//   Contact is that frame's time: the first frame where the ball has visibly moved.
// - Arrival: after contact, the first of
//   (i) a gap of GAP_FRAMES or more frames with no ball (it left the frame or vanished into the net):
//       arrival = time of the first missing frame;
//   (ii) a detected frame whose speed (centre distance per second) has fallen below SLOW_RATIO of
//       the peak speed so far (the net stopped it): arrival = that frame's time.
// - Either value is null when the rule never fires.
// Limitation: no goal line is detected. Stop/vanish is a proxy that lands at or after the line for
// side-on shots into an empty net, and can be early if the detector loses the ball in flight.

export const REST_FRAMES = 5;
export const CONFIRM = 2;
export const GAP_FRAMES = 3;
export const SLOW_RATIO = 0.2;

const centre = (f) => ({ cx: f.x + f.w / 2, cy: f.y + f.h / 2 });
const dist = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
const med = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** @param {{t:number,x:number|null,y:number|null,w:number|null,h:number|null,score:number|null}[]} frames */
export function proposeTimes(frames) {
  const seen = frames.filter((f) => f.x !== null);
  if (seen.length < REST_FRAMES + CONFIRM + 1) return { contact: null, arrival: null };
  const rest = seen.slice(0, REST_FRAMES).map(centre);
  const restPos = { cx: med(rest.map((c) => c.cx)), cy: med(rest.map((c) => c.cy)) };
  const ballW = med(seen.slice(0, REST_FRAMES).map((f) => f.w));
  const threshold = Math.max(0.5 * ballW, 0.01);

  let contactIdx = -1;
  for (let i = REST_FRAMES; i + CONFIRM < seen.length; i++) {
    const moved = [0, ...Array.from({ length: CONFIRM }, (_, k) => k + 1)].every(
      (k) => dist(centre(seen[i + k]), restPos) > threshold,
    );
    if (moved) {
      contactIdx = i;
      break;
    }
  }
  if (contactIdx < 0) return { contact: null, arrival: null };
  const contact = seen[contactIdx].t;

  // Walk every sampled frame after contact so gaps (missing frames) are visible.
  const start = frames.indexOf(seen[contactIdx]);
  let missing = 0;
  let firstMissing = null;
  let prev = seen[contactIdx];
  let peak = 0;
  for (let i = start + 1; i < frames.length; i++) {
    const f = frames[i];
    if (f.x === null) {
      if (missing === 0) firstMissing = f.t;
      missing++;
      if (missing >= GAP_FRAMES) return { contact, arrival: firstMissing };
      continue;
    }
    missing = 0;
    const dt = f.t - prev.t;
    const speed = dt > 0 ? dist(centre(f), centre(prev)) / dt : 0;
    if (peak > 0 && speed < SLOW_RATIO * peak) return { contact, arrival: f.t };
    peak = Math.max(peak, speed);
    prev = f;
  }
  // Ball still missing at the end of the clip (fewer than GAP_FRAMES frames left): it left the frame.
  return { contact, arrival: missing > 0 ? firstMissing : null };
}
