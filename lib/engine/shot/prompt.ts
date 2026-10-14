import "server-only";
import { levelSection, profileSection, slowMoNote } from "@/lib/engine/prompts/sections/context";
import { CONFIDENCE_RUBRIC } from "@/lib/engine/prompts/sections/output";
import type { PromptCtx, PromptSection } from "@/lib/engine/prompts/types";
import type { ShotMode } from "@/lib/shot/ids";

const roleSection = (): string =>
  `You are an expert shooting coach watching one shot at an empty goal. Watch this complete video. The player strikes the ball once at the goal (7.32 m wide, 2.44 m high). Report what you can see: when the ball is struck and arrives, where it goes, how it flies, and how well it was struck.`;

/** The slow-motion note on its own (the shared note starts with a newline). */
const slowMoSection = (ctx: PromptCtx): string | null => slowMoNote(ctx).trim() || null;

const MODE_BLOCKS: Record<ShotMode, string> = {
  penalty: `SHOT MODE: PENALTY — a penalty from the spot.
- Describe the run-up: its length, angle and rhythm.
- Note any stutter step or pause in the run-up.
- Judge composure: a calm, committed strike versus a rushed or hesitant one.
- Fill penalty (style, composure, note).`,
  freekick: `SHOT MODE: FREE KICK — a dead-ball shot, with or without a wall.
- If there is a wall, say whether the ball cleared it or hit it.
- Judge the dip: how sharply the ball drops after clearing the wall height.
- Fill freeKick (wallClearance, dip, note).`,
  openplay: `SHOT MODE: OPEN PLAY — a shot from open play.
- Say whether it was struck first-time, as a volley, after a set-up touch, or after a dribble.
- Judge how telegraphed the shot is: does the body shape give away the target early, or is it disguised?`,
};

const modeSection = (ctx: PromptCtx): string | null => (ctx.shot ? MODE_BLOCKS[ctx.shot.mode] : null);

const distanceSection = (ctx: PromptCtx): string | null => {
  const d = ctx.shot?.distanceM;
  if (d === null || d === undefined) return null;
  return `DISTANCE: The player says the shot was taken from about ${d} m. Do not estimate the distance.`;
};

const timingSection = (): string => `TIMING — mark two moments on the clip timeline:
- contactTime is the frame the foot meets the ball.
- arrivalTime is the frame the ball crosses the goal line or passes the goal.
- Both are clip times in "m:ss.s" (e.g. "0:02.4"), as precise as the video allows. Read them from the video's own timeline, not real-world time.`;

const zoneSection = (): string => `ZONE — where the ball went. Use the best evidence available, net first:
(1) net movement where the ball hits the net ("net_movement"),
(2) the ball in the net where it comes to rest or bulges ("ball_in_net"),
(3) the flight path as it crosses the line, only as a fallback ("flight_path").
Use "missed" as zoneEvidence when the ball misses the goal.
Zones are as seen on screen from the shooter's side: left and right are the screen's left and right.
- On target, a 3x3 grid: top row "TL", "TC", "TR"; middle row "ML", "MC", "MR"; bottom row "BL", "BC", "BR".
- Use a miss zone when the ball misses: "miss_high" (over the bar), "miss_left", "miss_right" (wide of the posts).
- Use ballVisible: false when the ball can't be followed from the kick to the goal; otherwise ballVisible is true.`;

const powerSection = (): string => `POWER (1-10) — how hard the ball was struck:
- 1 = barely rolls to the goal
- 3 = a gentle side-foot pass into the goal
- 5 = a firm, controlled strike
- 7 = a strong, driven shot
- 9 = a full-power strike
- 10 = an elite, pro-level thunderbolt`;

const bandsSection = (): string => `SHOT QUALITY BANDS (shotQuality, 0-100, the whole strike: technique, placement and power together):
- 85+ = clean contact, hard and well placed
- 70-84 = good strike with one small flaw
- 50-69 = on the right lines but clear technique errors
- below 50 = scuffed, mishit or badly placed`;

const confidenceSection = (): string =>
  `CONFIDENCE — score below 50 if you cannot clearly see the contact or the ball's arrival at the goal. ${CONFIDENCE_RUBRIC}`;

const requiredSection = (): string => `REQUIRED FIELDS — include ALL of these. Keep every text field concise (1-2 sentences):
- ballVisible (boolean), contactTime and arrivalTime ("m:ss.s").
- zone (one of the zones above) and zoneEvidence ("net_movement", "ball_in_net", "flight_path" or "missed").
- shotType: "first_time", "volley", "set_up", "after_dribble", "penalty" or "free_kick".
- power (1-10, using the scale above).
- trajectory: "flat", "dipping", "rising", "curling_left", "curling_right" or "knuckle" (little spin, wobbling flight).
- curl: "none", "slight" (under 0.5 m of bend), "moderate" (0.5-1.5 m) or "heavy" (over 1.5 m).
- technique: approach, plantFoot, contact, followThrough, bodyShape — one sentence each on what you see.
- shotQuality (0-100, using the bands above), summary (2-3 sentences on THIS shot), tips (up to 3 short cues), toNextLevel (the one change that would lift this shot to the next level).
- penalty — penalty mode only: style ("placed", "powered", "panenka", "driven_low" or "stutter"), composure (0-100), note. Leave it out in other modes.
- freeKick — free-kick mode only: wallClearance ("cleared" over or around the wall, "hit_wall", "no_wall" when no wall was used, "none" when a wall was there but not in the ball's path), dip ("none", "slight" or "significant"), note. Leave it out in other modes.
- confidenceScore (0-100, using the confidence rubric above) and confidenceReason.
Return ONLY a JSON object matching the response schema.`;

export const SHOT_SECTIONS: PromptSection[] = [
  roleSection,
  profileSection,
  levelSection,
  slowMoSection,
  modeSection,
  distanceSection,
  timingSection,
  zoneSection,
  powerSection,
  bandsSection,
  confidenceSection,
  requiredSection,
];
