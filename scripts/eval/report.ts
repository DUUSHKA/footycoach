import fs from "node:fs";
import path from "node:path";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import type { EvalConfig } from "./args";
import type { Status } from "./score";

/**
 * USD per 1M tokens, standard paid tier. Checked 2026-10-08 at
 * https://ai.google.dev/gemini-api/docs/pricing.
 * gemini-3.8-flash doubles on 2027-01-01 (1.50 / 7.50). gemini-3.1-pro-preview
 * is the <=200k-token prompt tier ($4 / $18 above that; clips are far below it).
 * priceFor prefers ENGINE_CONFIG's prices for the models it has; this table covers
 * the rest (gemini-3.1-pro-preview). Tokens are priced per model actually called.
 */
export const PRICES: Record<string, { in: number; out: number }> = {
  "gemini-3.8-flash": { in: 0.75, out: 3.75 },
  "gemini-3.5-flash-lite": { in: 0.3, out: 2.5 },
  "gemini-3.1-pro-preview": { in: 2, out: 12 },
};

export interface ClipRow {
  name: string;
  case: string;
  expectedStatus: string;
  majorityStatus: Status | null;
  medianScore?: number;
  baselineMedian?: number;
  contactHit?: boolean;
  pass: boolean;
  skipped?: boolean;
  reasons: string[];
  /** Runs that returned an outcome (and usage). Crashed runs are counted apart. */
  analyses: number;
  crashed?: number;
  inputTokens: number;
  outputTokens: number;
  /** Tokens by the model that was called (pre-check and main models differ). */
  byModel: Record<string, { in: number; out: number }>;
}

export interface ConfigRun {
  label: string;
  config: EvalConfig;
  runsPerClip: number;
  clips: ClipRow[];
}

export interface Summary {
  passed: number;
  failed: number;
  skipped: number;
  refilmAccuracy: string;
  wrongTechniqueAccuracy: string;
  contactHits: string;
  inputTokens: number;
  outputTokens: number;
  analyses: number;
  crashed: number;
  /** USD per analysis, or null when the model's price is unknown. */
  costPerAnalysis: number | null;
}

const ratio = (hit: number, total: number) => (total ? `${hit}/${total}` : "n/a");

export function priceFor(model: string): { in: number; out: number } | undefined {
  for (const m of [ENGINE_CONFIG.main, ENGINE_CONFIG.precheck]) {
    if (m.id === model) return { in: m.costPerMTokIn, out: m.costPerMTokOut };
  }
  return PRICES[model];
}

/** USD for the tokens, each model at its own rate; null when any model's price is unknown. */
export function estimateCost(byModel: Record<string, { in: number; out: number }>): number | null {
  let total = 0;
  for (const [model, t] of Object.entries(byModel)) {
    const p = priceFor(model);
    if (!p) return null;
    total += (t.in * p.in + t.out * p.out) / 1_000_000;
  }
  return total;
}

function mergeModels(rows: ClipRow[]): Record<string, { in: number; out: number }> {
  const out: Record<string, { in: number; out: number }> = {};
  for (const r of rows) {
    for (const [m, t] of Object.entries(r.byModel)) {
      out[m] = { in: (out[m]?.in ?? 0) + t.in, out: (out[m]?.out ?? 0) + t.out };
    }
  }
  return out;
}

export function summarize(run: ConfigRun): Summary {
  const rows = run.clips;
  const accuracy = (c: string) => {
    const of = rows.filter((r) => r.case === c);
    return ratio(of.filter((r) => r.pass).length, of.length);
  };
  const withContact = rows.filter((r) => r.contactHit !== undefined);
  const inputTokens = rows.reduce((n, r) => n + r.inputTokens, 0);
  const outputTokens = rows.reduce((n, r) => n + r.outputTokens, 0);
  const analyses = rows.reduce((n, r) => n + r.analyses, 0);
  const cost = estimateCost(mergeModels(rows));
  return {
    passed: rows.filter((r) => r.pass && !r.skipped).length,
    failed: rows.filter((r) => !r.pass && !r.skipped).length,
    skipped: rows.filter((r) => r.skipped).length,
    refilmAccuracy: accuracy("poor_filming"),
    wrongTechniqueAccuracy: accuracy("wrong_technique"),
    contactHits: ratio(withContact.filter((r) => r.contactHit).length, withContact.length),
    inputTokens,
    outputTokens,
    analyses,
    crashed: rows.reduce((n, r) => n + (r.crashed ?? 0), 0),
    costPerAnalysis: cost === null || !analyses ? null : cost / analyses,
  };
}

const usd = (n: number | null) => (n === null ? "n/a" : `$${n.toFixed(4)}`);
const cell = (n: number | undefined) => (n === undefined ? "-" : String(Math.round(n * 10) / 10));
const contactCell = (r: ClipRow) => (r.contactHit === undefined ? "-" : r.contactHit ? "hit" : "miss");

function verdictCell(r: ClipRow): string {
  if (r.skipped) return `skipped (${r.reasons.join("; ")})`;
  return r.pass ? "pass" : `FAIL (${r.reasons.join("; ")})`;
}

const escape = (s: string) => s.replace(/\|/g, "\\|");

export function renderMarkdown(runs: ConfigRun[], at: Date): string {
  const out: string[] = [`# Eval report ${at.toISOString()}`, ""];
  for (const run of runs) {
    const s = summarize(run);
    out.push(`## ${run.label}`, "", `Model ${run.config.mainModel}, video ${run.config.videoProcessing}, ${run.runsPerClip} runs per clip.`, "");
    out.push("| Clip | Expected | Got (majority) | Median score | Baseline median | Contact hit | Cost/analysis | Pass |");
    out.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const r of run.clips) {
      const cost = estimateCost(r.byModel);
      const perAnalysis = cost === null || !r.analyses ? null : cost / r.analyses;
      out.push(
        `| ${r.name} | ${r.expectedStatus} | ${r.majorityStatus ?? "none"} | ${cell(r.medianScore)} | ${cell(r.baselineMedian)} | ${contactCell(r)} | ${usd(perAnalysis)} | ${escape(verdictCell(r))} |`,
      );
    }
    out.push(
      "",
      `Summary: ${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped; refilm accuracy ${s.refilmAccuracy}; wrong-technique accuracy ${s.wrongTechniqueAccuracy}; contact hits ${s.contactHits}; tokens ${s.inputTokens} in / ${s.outputTokens} out; cost per analysis ${usd(s.costPerAnalysis)} (${s.analyses} analyses${s.crashed ? `, ${s.crashed} crashed runs not counted` : ""}).`,
      "",
    );
  }
  if (runs.length > 1) {
    out.push("## Comparison", "", "| Config | Passed | Failed | Skipped | Refilm | Wrong technique | Contact | Tokens in | Tokens out | Cost/analysis |");
    out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const run of runs) {
      const s = summarize(run);
      out.push(
        `| ${run.label} | ${s.passed} | ${s.failed} | ${s.skipped} | ${s.refilmAccuracy} | ${s.wrongTechniqueAccuracy} | ${s.contactHits} | ${s.inputTokens} | ${s.outputTokens} | ${usd(s.costPerAnalysis)} |`,
      );
    }
    out.push("");
  }
  return out.join("\n");
}

/**
 * Writes eval/runs/<timestamp>--<label>.json and .md. One run: its own label.
 * Several (--compare): label "compare", one file pair holding every config.
 */
export function writeReport(
  runs: ConfigRun[],
  dir = "eval/runs",
  at: Date = new Date(),
): { jsonPath: string; mdPath: string } {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = at.toISOString().replace(/:/g, "-");
  const label = runs.length === 1 ? runs[0].label : "compare";
  const base = path.join(dir, `${stamp}--${label}`);
  const json = runs.map((r) => ({ ...r, summary: summarize(r) }));
  fs.writeFileSync(`${base}.json`, JSON.stringify({ generatedAt: at.toISOString(), runs: json }, null, 2));
  fs.writeFileSync(`${base}.md`, renderMarkdown(runs, at));
  return { jsonPath: `${base}.json`, mdPath: `${base}.md` };
}
