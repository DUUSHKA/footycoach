// Shared with the browser: type-only imports from the engine.
import type { Marker } from "@/components/ui/VideoPlayer";
import type { SingleResult } from "@/lib/engine/result";
import { parseTimestamp } from "@/lib/time";

type MarkerSource = Pick<SingleResult, "contactAt" | "improvements">;

function inClip(timestamp: string, durationSec?: number): number | null {
  const t = parseTimestamp(timestamp);
  if (t === null || t < 0) return null;
  if (durationSec !== undefined && t > durationSec) return null;
  return t;
}

/** Contact marker plus one fix marker per improvement; malformed or out-of-clip timestamps are skipped. */
export function buildMarkers(result: MarkerSource, durationSec?: number): Marker[] {
  const markers: Marker[] = [];
  const contact = inClip(result.contactAt, durationSec);
  if (contact !== null) markers.push({ id: "contact", timeSec: contact, label: "Ball contact", kind: "contact" });
  result.improvements.forEach((imp, i) => {
    const t = inClip(imp.timestamp, durationSec);
    if (t !== null) markers.push({ id: `fix-${i}`, timeSec: t, label: `${imp.phase}: ${imp.issue}`, kind: "fix" });
  });
  return markers;
}

/** Seek target for "Show me": only when the clip length is known and the timestamp fits it. */
export function fixSeekTime(timestamp: string, durationSec: number | undefined): number | null {
  if (durationSec === undefined) return null;
  return inClip(timestamp, durationSec);
}
