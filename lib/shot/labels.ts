// Browser-safe: no server-only imports. Shot labels shared by the analyse and results screens.
import type { ShotMode, Zone } from "./ids";

export const SHOT_MODE_LABELS: Record<ShotMode, string> = {
  openplay: "Open play",
  penalty: "Penalty",
  freekick: "Free kick",
};

export const ZONE_LABELS: Record<Zone, string> = {
  TL: "Top left",
  TC: "Top centre",
  TR: "Top right",
  ML: "Middle left",
  MC: "Middle centre",
  MR: "Middle right",
  BL: "Bottom left",
  BC: "Bottom centre",
  BR: "Bottom right",
  miss_left: "Missed left",
  miss_high: "Missed high",
  miss_right: "Missed right",
};

const METRES_PER_YARD = 0.9144;

/** "18 yd · 16 m": both rounded from the yards, so the label matches the chip the player picked. */
export const yardsLabel = (yd: number) => `${yd} yd · ${Math.round(yd * METRES_PER_YARD)} m`;

/** Stored metres back to the yards label ("18 yd · 16 m"), or "Distance not given". */
export const distanceLabel = (m: number | null) =>
  m === null ? "Distance not given" : yardsLabel(Math.round(m / METRES_PER_YARD));
