// Browser-safe: no server-only imports. lib/time.ts has no imports, so parseTimestamp is reused directly.
import { parseTimestamp } from "@/lib/time";
import {
  ESTIMATE_BASE_MPH,
  ESTIMATE_MPH_PER_POWER,
  MAX_FLIGHT_S,
  MIN_FLIGHT_S,
  MPS_TO_KPH,
  MPS_TO_MPH,
  SPEED_CAP_MPH,
} from "./keeperConfig";

export type ShotSpeed = { mps: number; mph: number; kph: number; source: "measured" | "estimated"; capped: boolean };

function fromMph(mph: number, source: ShotSpeed["source"], capped: boolean): ShotSpeed {
  const mps = mph / MPS_TO_MPH;
  return { mps, mph, kph: mps * MPS_TO_KPH, source, capped };
}

/** Measured flight in real seconds, or null when any measured condition fails. */
function measuredFlight(input: { distanceM: number | null; contactTime: string; arrivalTime: string; slowMoFactor: number | null }): number | null {
  if (input.distanceM === null) return null;
  const contact = parseTimestamp(input.contactTime);
  const arrival = parseTimestamp(input.arrivalTime);
  if (contact === null || arrival === null) return null;
  const flight = (arrival - contact) / (input.slowMoFactor ?? 1);
  // Small epsilon so decimal-second inputs exactly on a bound (e.g. 0.3 / 2) are accepted.
  const eps = 1e-9;
  return flight >= MIN_FLIGHT_S - eps && flight <= MAX_FLIGHT_S + eps ? flight : null;
}

export function shotSpeed(input: {
  distanceM: number | null;
  contactTime: string;
  arrivalTime: string;
  slowMoFactor: number | null;
  power: number;
}): ShotSpeed {
  const flight = measuredFlight(input);
  if (flight === null || input.distanceM === null) {
    return fromMph(ESTIMATE_BASE_MPH + input.power * ESTIMATE_MPH_PER_POWER, "estimated", false);
  }
  const mps = input.distanceM / flight;
  const mph = mps * MPS_TO_MPH;
  if (mph > SPEED_CAP_MPH) return fromMph(SPEED_CAP_MPH, "measured", true);
  return { mps, mph, kph: mps * MPS_TO_KPH, source: "measured", capped: false };
}
