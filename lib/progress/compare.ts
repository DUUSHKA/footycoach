// Pure helpers for the compare screen: which sessions can be compared, and what differs between two.
import { toConsistencyView } from "@/lib/results/consistencyView";
import { toView } from "@/lib/results/view";
import type { AnalysisRecord } from "@/lib/store/types";
import { modeKey, scored, scoreOf } from "./score";

export type CompareMode = "single" | "consistency";
export type Scored = { record: AnalysisRecord; score: number };
export type Choice = { techniqueId: string; modes: CompareMode[] };
export type Query = { technique?: string; mode?: string; a?: string; b?: string };

export type Selection = {
  choices: Choice[];
  technique: string;
  modes: CompareMode[];
  mode: CompareMode;
  /** Scored sessions of the chosen technique and mode, newest first. */
  sessions: Scored[];
  a: Scored;
  b: Scored;
};

/** Eligible modes for one technique, the mode of the newest session first. */
function modesOf(items: Scored[]): { modes: CompareMode[]; latest: string } {
  const byMode = new Map<CompareMode, Scored[]>();
  for (const s of items) {
    const m = modeKey(s.record);
    if (m) byMode.set(m, [...(byMode.get(m) ?? []), s]);
  }
  const eligible = [...byMode].filter(([, list]) => list.length >= 2);
  eligible.sort(([, x], [, y]) => y[0].record.createdAt.localeCompare(x[0].record.createdAt));
  return { modes: eligible.map(([m]) => m), latest: eligible[0]?.[1][0].record.createdAt ?? "" };
}

/** Techniques with at least two scored sessions of one mode, the most recently trained first. */
export function eligibleChoices(records: AnalysisRecord[]): Choice[] {
  const byTechnique = new Map<string, Scored[]>();
  for (const s of scored(records)) {
    byTechnique.set(s.record.techniqueId, [...(byTechnique.get(s.record.techniqueId) ?? []), s]);
  }
  return [...byTechnique]
    .map(([techniqueId, items]) => ({ techniqueId, ...modesOf(items) }))
    .filter((c) => c.modes.length > 0)
    .sort((x, y) => y.latest.localeCompare(x.latest))
    .map(({ techniqueId, modes }) => ({ techniqueId, modes }));
}

/** Applies the picks to what is available; anything invalid falls back to the defaults. */
export function resolveSelection(records: AnalysisRecord[], query: Query): Selection | null {
  const choices = eligibleChoices(records);
  const choice = choices.find((c) => c.techniqueId === query.technique) ?? choices[0];
  if (!choice) return null;
  const mode = choice.modes.find((m) => m === query.mode) ?? choice.modes[0];
  const sessions = scored(records).filter((s) => s.record.techniqueId === choice.techniqueId && modeKey(s.record) === mode);
  const a = sessions.find((s) => s.record.id === query.a) ?? sessions[1];
  const b = sessions.find((s) => s.record.id === query.b) ?? sessions[0];
  return { choices, technique: choice.techniqueId, modes: choice.modes, mode, sessions, a, b };
}

export type PhaseRow = { name: string; a?: number; b?: number; delta?: number };

export type Details = {
  /** Session score, B minus A. */
  delta: number;
  phases: PhaseRow[];
  consistency?: { a: number; b: number; delta: number };
  strengths: [string[], string[]];
  nextSteps: [string | undefined, string | undefined];
};

type Side = { phases: { name: string; score: number }[]; strengths: string[]; nextStep?: string; consistency?: number };

function sideOf(record: AnalysisRecord): Side {
  if (record.mode === "consistency" && !record.legacy) {
    const v = toConsistencyView(record);
    return { phases: [], strengths: v?.whatStaysSolid ?? [], nextStep: v?.nextStep, consistency: v?.score };
  }
  const v = toView(record);
  return { phases: v?.phases ?? [], strengths: v?.strengths ?? [], nextStep: v?.nextStep };
}

export function compareDetails(a: AnalysisRecord, b: AnalysisRecord): Details {
  const x = sideOf(a);
  const y = sideOf(b);
  const names = [...new Set([...x.phases, ...y.phases].map((p) => p.name))];
  const pick = (side: Side, name: string) => side.phases.find((p) => p.name === name)?.score;
  const phases = names.map((name): PhaseRow => {
    const pa = pick(x, name);
    const pb = pick(y, name);
    return { name, a: pa, b: pb, delta: pa === undefined || pb === undefined ? undefined : pb - pa };
  });
  return {
    delta: (scoreOf(b) ?? 0) - (scoreOf(a) ?? 0),
    phases,
    ...(x.consistency !== undefined && y.consistency !== undefined
      ? { consistency: { a: x.consistency, b: y.consistency, delta: y.consistency - x.consistency } }
      : {}),
    strengths: [x.strengths, y.strengths],
    nextSteps: [x.nextStep, y.nextStep],
  };
}

/** "+4", "-4" or "±0". */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : "±0");
