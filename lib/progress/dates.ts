const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const keyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Local calendar day as a sortable key, e.g. "2026-10-13". */
export function dayKey(iso: string): string {
  return keyOf(new Date(iso));
}

/** "Today", "Yesterday", else "13 Oct 2026" (local time; `now` is injected for tests). */
export function dayLabel(iso: string, now: Date): string {
  const key = dayKey(iso);
  if (key === keyOf(now)) return "Today";
  if (key === keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12))) return "Yesterday";
  return absoluteDay(iso);
}

/** "14 Oct 2026" (local time), never "Today". */
export function absoluteDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
