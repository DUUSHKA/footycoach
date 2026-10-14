// Browser-safe: no server-only imports.
import type { ShotMode } from "./ids";

const ALL_MODES = [
  "Film from behind the shooter, slightly to one side, with the whole goal in frame.",
  "Keep the camera still; a tripod or a friend helps.",
  "Slow motion makes the speed much more accurate.",
  "Make sure the ball can be seen from the kick until it reaches the goal.",
];

const BY_MODE: Record<ShotMode, string[]> = {
  openplay: [],
  penalty: ["Stand 2–3 m behind the penalty spot, slightly to one side."],
  freekick: ["Include the wall if you use one."],
};

/** Shot filming tips: the all-mode tips, then the mode's own (none without a mode). */
export function shotFilmingTips(mode?: ShotMode): string[] {
  return [...ALL_MODES, ...(mode ? BY_MODE[mode] : [])];
}
