import fs from "node:fs";
import path from "node:path";
import { ENGINE_CONFIG, EXTRA_MODEL_PRICES } from "@/lib/engine/config/models";
import type { EvalConfig } from "./args";
import type { Status } from "./score";

export interface ClipRow {
  name: string;
  case: string;
  expectedStatus: string;
  majorityStatus: Status | null;
  medianScore?: number;
  /** Consistency clips: expected.reps and the median repsDetected over ok runs. */
  expectedReps?: number;
  medianReps?: number;
  /** Sequence clips: expected.techniques and the ids the median run detected, in order. */
  expectedTechniques?: string[];
  detectedTechniques?: string[];
  baselineMedian?: number;
  /** Shot clips: expected.zone and the most common zone over ok runs. */
  expectedZone?: string;
  zone?: string;
  /** Shot clips: median model contact/arrival times (s) and median absolute errors (s) against the manifest. */
  contactSec?: number;
  arrivalSec?: number;
  contactErrorSec?: number;
  arrivalErrorSec?: number;
  contactHit?: boolean;
  pass: boolean;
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

/** USD per 1M tokens for a model: ENGINE_CONFIG first, then the eval-only price table. */
export function priceFor(model: string): { in: number; out: number } | undefined {
  for (const m of [ENGINE_CONFIG.main, ENGINE_CONFIG.precheck]) {
    if (m.id === model) return { in: m.costPerMTokIn, out: m.costPerMTokOut };
  }
  const extra = EXTRA_MODEL_PRICES[model];
  return extra ? { in: extra.costPerMTokIn, out: extra.costPerMTokOut } : undefined;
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
    passed: rows.filter((r) => r.pass).length,
    failed: rows.filter((r) => !r.pass).length,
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

const repsCell = (r: ClipRow) =>
  r.expectedReps === undefined ? "-" : `${r.expectedReps} / ${r.medianReps ?? "-"}`;

const techniquesCell = (r: ClipRow) =>
  r.expectedTechniques === undefined
    ? "-"
    : `${r.expectedTechniques.join(", ")} / ${r.detectedTechniques?.join(", ") || "-"}`;

const isShot = (r: ClipRow) => r.zone !== undefined || r.expectedZone !== undefined;
const zoneCell = (r: ClipRow) => (isShot(r) ? `${r.expectedZone ?? "-"} / ${r.zone ?? "-"}` : "-");
const secs = (n: number | undefined) => (n === undefined ? "-" : `${n.toFixed(2)} s`);
const timingCell = (r: ClipRow) =>
  r.contactErrorSec === undefined && r.arrivalErrorSec === undefined
    ? "-"
    : `${secs(r.contactErrorSec)} / ${secs(r.arrivalErrorSec)}`;

function verdictCell(r: ClipRow): string {
  return r.pass ? "pass" : `FAIL (${r.reasons.join("; ")})`;
}

const escape = (s: string) => s.replace(/\|/g, "\\|");

export function renderMarkdown(runs: ConfigRun[], at: Date): string {
  const out: string[] = [`# Eval report ${at.toISOString()}`, ""];
  for (const run of runs) {
    const s = summarize(run);
    out.push(`## ${run.label}`, "", `Model ${run.config.mainModel}, video ${run.config.videoProcessing}, ${run.runsPerClip} runs per clip.`, "");
    out.push("| Clip | Expected | Got (majority) | Median score | Reps | Techniques (expected / got) | Zone (expected / got) | Timing error (contact / arrival) | Baseline median | Contact hit | Cost/analysis | Pass |");
    out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const r of run.clips) {
      const cost = estimateCost(r.byModel);
      const perAnalysis = cost === null || !r.analyses ? null : cost / r.analyses;
      out.push(
        `| ${r.name} | ${r.expectedStatus} | ${r.majorityStatus ?? "none"} | ${cell(r.medianScore)} | ${repsCell(r)} | ${escape(techniquesCell(r))} | ${zoneCell(r)} | ${timingCell(r)} | ${cell(r.baselineMedian)} | ${contactCell(r)} | ${usd(perAnalysis)} | ${escape(verdictCell(r))} |`,
      );
    }
    out.push(
      "",
      `Summary: ${s.passed} passed, ${s.failed} failed; refilm accuracy ${s.refilmAccuracy}; wrong-technique accuracy ${s.wrongTechniqueAccuracy}; contact hits ${s.contactHits}; tokens ${s.inputTokens} in / ${s.outputTokens} out; cost per analysis ${usd(s.costPerAnalysis)} (${s.analyses} analyses${s.crashed ? `, ${s.crashed} crashed runs not counted` : ""}).`,
      "",
    );
  }
  if (runs.length > 1) {
    out.push("## Comparison", "", "| Config | Passed | Failed | Refilm | Wrong technique | Contact | Tokens in | Tokens out | Cost/analysis |");
    out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const run of runs) {
      const s = summarize(run);
      out.push(
        `| ${run.label} | ${s.passed} | ${s.failed} | ${s.refilmAccuracy} | ${s.wrongTechniqueAccuracy} | ${s.contactHits} | ${s.inputTokens} | ${s.outputTokens} | ${usd(s.costPerAnalysis)} |`,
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
