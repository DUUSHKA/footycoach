import "server-only";
import { z } from "zod";
import { score } from "@/lib/engine/result";
import { MISSES, ZONES, type ShotMode, type Zone } from "@/lib/shot/ids";

const sentence = z.string();

export const ShotResultSchema = z.object({
  ballVisible: z.boolean(),
  // "m:ss.s" strings; format deliberately not enforced (speed calculation skips bad ones).
  contactTime: z.string(),
  arrivalTime: z.string(),
  zone: z.enum([...ZONES, ...MISSES]),
  zoneEvidence: z.enum(["net_movement", "ball_in_net", "flight_path", "missed"]),
  shotType: z.enum(["first_time", "volley", "set_up", "after_dribble", "penalty", "free_kick"]),
  power: z.number().int().min(1).max(10),
  trajectory: z.enum(["flat", "dipping", "rising", "curling_left", "curling_right", "knuckle"]),
  curl: z.enum(["none", "slight", "moderate", "heavy"]),
  technique: z.object({
    approach: sentence,
    plantFoot: sentence,
    contact: sentence,
    followThrough: sentence,
    bodyShape: sentence,
  }),
  shotQuality: score,
  summary: z.string(),
  tips: z.array(z.string()).max(3),
  toNextLevel: z.string(),
  penalty: z
    .object({
      style: z.enum(["placed", "powered", "panenka", "driven_low", "stutter"]),
      composure: score,
      note: z.string(),
    })
    .optional(),
  freeKick: z
    .object({
      wallClearance: z.enum(["none", "cleared", "hit_wall", "no_wall"]),
      dip: z.enum(["none", "slight", "significant"]),
      note: z.string(),
    })
    .optional(),
  confidenceScore: score,
  confidenceReason: z.string(),
});

export type ShotResult = z.infer<typeof ShotResultSchema>;

export type StoredShotResult = ShotResult & {
  mode: ShotMode;
  distanceM: number | null;
  slowMoFactor: number | null;
  corrections?: { zone?: Zone; contactTime?: string; arrivalTime?: string };
};
