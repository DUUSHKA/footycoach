import fs from "node:fs";
import path from "node:path";
import type { EvalConfig } from "./args";
import type { Status } from "./score";

/**
 * USD per 1M tokens, standard paid tier. Checked 2026-10-08 at
 * https://ai.google.dev/gemini-api/docs/pricing.
 * gemini-3.8-flash doubles on 2027-01-01 (1.50 / 7.50). gemini-3.1-pro-preview
 * is the <=200k-token prompt tier ($4 / $18 above that; clips are far below it).
 * The report prices ALL tokens of an analysis (pre-checks included) at the main
 * model's rates, so cost is a slight overestimate.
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
  analyses: number;
  inputTokens: number;
  outputTokens: number;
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
  /** USD per analysis, or null when the model's price is unknown. */
  costPerAnalysis: number | null;
}

const ratio = (hit: number, total: number) => (total ? `${hit}/${total}` : "n/a");

export function estimateCost(model: string, inTok: number, outTok: number): number | null {
  const p = PRICES[model];
  return p ? (inTok * p.in + outTok * p.out) / 1_000_000 : null;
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
  const cost = estimateCost(run.config.mainModel, inputTokens, outputTokens);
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
      const cost = estimateCost(run.config.mainModel, r.inputTokens, r.outputTokens);
      const perAnalysis = cost === null || !r.analyses ? null : cost / r.analyses;
      out.push(
        `| ${r.name} | ${r.expectedStatus} | ${r.majorityStatus ?? "none"} | ${cell(r.medianScore)} | ${cell(r.baselineMedian)} | ${contactCell(r)} | ${usd(perAnalysis)} | ${escape(verdictCell(r))} |`,
      );
    }
    out.push(
      "",
      `Summary: ${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped; refilm accuracy ${s.refilmAccuracy}; wrong-technique accuracy ${s.wrongTechniqueAccuracy}; contact hits ${s.contactHits}; tokens ${s.inputTokens} in / ${s.outputTokens} out; cost per analysis ${usd(s.costPerAnalysis)}.`,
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
