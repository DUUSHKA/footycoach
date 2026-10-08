const CLOCK = /^(\d{1,2}):([0-5]\d(?:\.\d)?)$/;
const SECONDS = /^\d+(\.\d+)?$/;

/** Parses "m:ss", "m:ss.s" (one decimal), "mm:ss" or bare seconds ("12", "12.5") into seconds; null when invalid. */
export function parseTimestamp(s: string): number | null {
  const clock = CLOCK.exec(s);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  if (SECONDS.test(s)) return Number(s);
  return null;
}
