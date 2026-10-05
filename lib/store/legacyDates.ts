// Date parsing for the old app's skill history (footycoach_gemini_v1).
//
// The old app stored session dates as toLocaleDateString("en-US", { month: "short", day: "numeric" }),
// e.g. "Mar 10", with no year, and appended new sessions to the end of each technique's array.
// Date.parse on such strings is engine-dependent (year 2001 in V8, NaN in Safari), so we parse
// "MMM D" ourselves and infer the year by walking from the newest entry (last) to the oldest,
// starting at the import date and stepping back one year whenever the month/day moves forward
// compared with the newer entry. Each date is placed at 12:00 UTC (same calendar day in almost
// every timezone) plus its array index in ms, so ordering within a technique stays stable.
// Strings that already carry a year (e.g. ISO) are kept as parsed; anything else falls back to `at`.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SHORT = /^([A-Za-z]{3})\s+(\d{1,2})$/;

function monthDay(v: unknown): { m: number; d: number } | undefined {
  if (typeof v !== "string") return undefined;
  const match = SHORT.exec(v.trim());
  if (!match) return undefined;
  const m = MONTHS.indexOf(match[1].toLowerCase());
  const d = Number(match[2]);
  return m >= 0 && d >= 1 && d <= 31 ? { m, d } : undefined;
}

const later = (a: { m: number; d: number }, b: { m: number; d: number }) => a.m > b.m || (a.m === b.m && a.d > b.d);

export function inferLegacyDates(raw: unknown[], at: Date): string[] {
  const out: string[] = new Array(raw.length);
  let year = at.getUTCFullYear();
  let ref = { m: at.getUTCMonth(), d: at.getUTCDate() };
  for (let i = raw.length - 1; i >= 0; i -= 1) {
    const md = monthDay(raw[i]);
    if (md) {
      if (later(md, ref)) year -= 1;
      ref = md;
      out[i] = new Date(Date.UTC(year, md.m, md.d, 12) + i).toISOString();
      continue;
    }
    const ms = typeof raw[i] === "string" ? Date.parse(raw[i] as string) : NaN;
    if (Number.isFinite(ms)) {
      const full = new Date(ms);
      year = full.getUTCFullYear();
      ref = { m: full.getUTCMonth(), d: full.getUTCDate() };
      out[i] = full.toISOString();
    } else {
      out[i] = at.toISOString();
    }
  }
  return out;
}
