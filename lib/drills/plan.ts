import type { TechniqueSummary } from "@/content/client";
import type { Drill, Level } from "@/content/schema";
import { dayKey } from "@/lib/progress/dates";
import { techniqueStats } from "@/lib/progress/stats";
import type { AnalysisRecord, Profile } from "@/lib/store/types";
import { drillCategory, drillsForTechnique, type Difficulty } from "./library";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const REST_TEXT = "Rest and recovery — let your body adapt.";

export type PlanDay = {
  /** Local YYYY-MM-DD. */
  date: string;
  weekday: (typeof WEEKDAYS)[number];
  rest: boolean;
  techniqueId?: string;
  drills: Drill[];
};

const LEVEL_DIFFICULTIES: Record<Level, readonly Difficulty[]> = {
  beginner: ["Beginner", "Intermediate"],
  intermediate: ["Beginner", "Intermediate"],
  advanced: ["Intermediate", "Advanced"],
  semi_pro: ["Intermediate", "Advanced"],
  professional: ["Advanced", "Expert"],
  elite: ["Advanced", "Expert"],
};
const DEFAULT_DIFFICULTIES: readonly Difficulty[] = ["Intermediate"];
const MAX_TRAINED = 6;
const MAX_UNTRAINED = 3;

/** Local Monday 00:00 of the week containing `date`. */
export function weekStart(date: Date): Date {
  const back = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - back);
}

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function pickFocus(
  records: readonly AnalysisRecord[],
  index: readonly TechniqueSummary[],
  start: Date,
  profile?: Pick<Profile, "level">,
): TechniqueSummary[] {
  const cutoff = start.toISOString();
  const stats = techniqueStats(records.filter((r) => r.createdAt < cutoff));
  const order = new Map(index.map((t, i) => [t.id, i]));
  const trained = index
    .filter((t) => stats.has(t.id))
    .sort((a, b) => stats.get(a.id)!.best - stats.get(b.id)!.best || order.get(a.id)! - order.get(b.id)!)
    .slice(0, MAX_TRAINED);
  const fits = profile ? LEVEL_DIFFICULTIES[profile.level] : DEFAULT_DIFFICULTIES;
  const fresh = index.filter((t) => !stats.has(t.id));
  const matching = fresh.filter((t) => fits.includes(t.difficulty));

  if (trained.length > 0) {
    const others = fresh.filter((t) => !matching.includes(t));
    return [...trained, ...[...matching, ...others].slice(0, MAX_UNTRAINED)];
  }
  // No history: three level-appropriate techniques, each from a different category.
  const picked: TechniqueSummary[] = [];
  const cats = new Set<string>();
  for (const t of [...matching, ...fresh]) {
    if (picked.length === MAX_UNTRAINED) break;
    if (cats.has(t.category)) continue;
    cats.add(t.category);
    picked.push(t);
  }
  return picked;
}

const REST_DAY = 6;

/** The technique `date` focuses on in its weekly plan; undefined on the rest day. */
export function focusForDay(
  records: readonly AnalysisRecord[],
  index: readonly TechniqueSummary[],
  date: Date,
  profile?: Pick<Profile, "level">,
): string | undefined {
  const day = (date.getDay() + 6) % 7;
  const focus = pickFocus(records, index, weekStart(date), profile);
  return day === REST_DAY || focus.length === 0 ? undefined : focus[day % focus.length].id;
}

const weekNumber = (start: Date) =>
  Math.floor(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) / 604_800_000);

/** Pure and deterministic: only records created before `start` count, so the plan is stable all week. */
export function weeklyPlan(
  records: readonly AnalysisRecord[],
  drills: readonly Drill[],
  index: readonly TechniqueSummary[],
  start: Date,
  profile?: Pick<Profile, "level">,
): PlanDay[] {
  const focus = pickFocus(records, index, start, profile);
  const week = weekNumber(start);
  return WEEKDAYS.map((weekday, di) => {
    const date = dayKey(addDays(start, di).toISOString());
    if (di === REST_DAY) return { date, weekday, rest: true, drills: [] };
    if (focus.length === 0) return { date, weekday, rest: false, drills: [] };
    const technique = focus[di % focus.length];
    const own = drillsForTechnique(drills, technique.id, 2);
    const general = drills.filter(
      (d) => drillCategory(d) === technique.category && !d.techniqueIds.includes(technique.id),
    );
    const extra = general.length ? [general[(week + di) % general.length]] : [];
    return { date, weekday, rest: false, techniqueId: technique.id, drills: [...own, ...extra] };
  });
}
