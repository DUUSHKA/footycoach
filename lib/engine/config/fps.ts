import "server-only";

const MIN_FPS = 0.1;
const MAX_FPS = 10;

const clamp = (n: number) => Math.min(MAX_FPS, Math.max(MIN_FPS, n));

/**
 * Frames per second to send for a clip, or null to omit the field.
 * Unknown or long (> 40 s) clips omit it. A slow-motion factor of 4 or more
 * means the clip already has many frames per real second, so sample fewer.
 */
export function fpsForClip(
  durationSec: number | null,
  slowMoFactor: number | null,
): number | null {
  if (durationSec === null || !Number.isFinite(durationSec) || durationSec <= 0) return null;
  if (slowMoFactor !== null && slowMoFactor >= 4) {
    return clamp(durationSec <= 20 ? 3 : 2);
  }
  if (durationSec <= 5) return clamp(10);
  if (durationSec <= 10) return clamp(6);
  if (durationSec <= 20) return clamp(4);
  if (durationSec <= 40) return clamp(2);
  return null;
}
