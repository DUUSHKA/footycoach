// Browser-safe: no server-only imports.
export const SHOT_ID = "shot";

export const SHOT_MODES = ["openplay", "penalty", "freekick"] as const;
export type ShotMode = (typeof SHOT_MODES)[number];

/** Nine on-target zones, as seen on screen from the shooter's side. */
export const ZONES = ["TL", "TC", "TR", "ML", "MC", "MR", "BL", "BC", "BR"] as const;
export const MISSES = ["miss_high", "miss_left", "miss_right"] as const;
export type Zone = (typeof ZONES)[number] | (typeof MISSES)[number];
