import fs from "node:fs";
import path from "node:path";
import { getPlayer, getPros, getTechnique } from "@/content";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import { withOverrides } from "@/lib/engine/config/models";
import { generateJson } from "@/lib/engine/gemini";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { runAnalysis, type RunDeps } from "@/lib/engine/run";
import type { Profile } from "@/lib/store/types";
import { configLabel, parseArgs, type EvalConfig } from "./args";
import { writeReport, summarize, type ClipRow, type ConfigRun } from "./report";
import { baselineMedian, clipPasses } from "./score";
import { ensureUpload, readCache } from "./uploads";

const CLIPS_DIR = "eval/clips";

function loadManifests(only?: string[]): { manifest: ClipManifest; video: string }[] {
  if (!fs.existsSync(CLIPS_DIR)) return [];
  const found: { manifest: ClipManifest; video: string }[] = [];
  for (const d of fs.readdirSync(CLIPS_DIR, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith(".")) continue;
    if (only && !only.includes(d.name)) continue;
    const file = path.join(CLIPS_DIR, d.name, "manifest.json");
    if (!fs.existsSync(file)) continue;
    found.push({
      manifest: ClipManifestSchema.parse(JSON.parse(fs.readFileSync(file, "utf8"))),
      video: path.join(CLIPS_DIR, d.name, "clip.mp4"),
    });
  }
  return found;
}

const evalProfile = (level: Profile["level"]): Profile => ({
  id: "eval",
  userId: "local",
  schemaVersion: 1,
  name: "Eval",
  level,
  foot: "right",
  units: "metric",
  proGender: "all",
});

async function evalClip(
  manifest: ClipManifest,
  upload: { fileUri: string; mimeType: string } | { error: string },
  config: EvalConfig,
  runs: number,
): Promise<ClipRow> {
  const base = {
    name: manifest.name,
    case: manifest.case,
    expectedStatus: manifest.expected.status,
    baselineMedian: baselineMedian(manifest),
    analyses: 0,
    inputTokens: 0,
    outputTokens: 0,
  };
  if ("error" in upload) {
    return { ...base, majorityStatus: "error", pass: false, reasons: [`upload failed: ${upload.error}`] };
  }
  const deps: RunDeps = {
    generate: generateJson,
    config: withOverrides(config),
    content: { getTechnique, getPros, getPlayer },
  };
  const outcomes: AnalysisOutcome[] = [];
  const signals: { slowMoFactor: number | null }[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  for (let i = 0; i < runs; i++) {
    try {
      const r = await runAnalysis(
        {
          mode: "single",
          techniqueId: manifest.techniqueId,
          fileUri: upload.fileUri,
          mimeType: upload.mimeType,
          durationSec: manifest.durationSec ?? null,
          measurements: null,
          profile: evalProfile(manifest.level),
        },
        deps,
      );
      outcomes.push(r.outcome);
      signals.push(r.signals);
      inputTokens += r.usage.inputTokens;
      outputTokens += r.usage.outputTokens;
    } catch (e) {
      // One broken analysis must not stop the eval.
      outcomes.push({ status: "error", message: e instanceof Error ? e.message : String(e) });
      signals.push({ slowMoFactor: null });
    }
  }
  const v = clipPasses(manifest, outcomes, signals);
  const errors = outcomes.flatMap((o) => (o.status === "error" ? [o.message] : []));
  const reasons = errors.length && !v.pass ? [...v.reasons, `errors: ${[...new Set(errors)].join("; ")}`] : v.reasons;
  return {
    ...base,
    majorityStatus: v.majorityStatus,
    medianScore: v.medianScore,
    contactHit: v.contactHit,
    pass: v.pass,
    skipped: v.skipped,
    reasons,
    analyses: outcomes.length,
    inputTokens,
    outputTokens,
  };
}

async function main(): Promise<void> {
  if (fs.existsSync(".env.local")) process.loadEnvFile?.(".env.local");
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set. Add it to .env.local or the environment.");
  }
  const clips = loadManifests(args.only);
  if (!clips.length) {
    throw new Error(
      `No clip manifests found in ${CLIPS_DIR}${args.only ? ` for --only ${args.only.join(",")}` : ""}. See eval/README.md.`,
    );
  }
  const cache = readCache();
  const uploads = new Map<string, { fileUri: string; mimeType: string } | { error: string }>();
  for (const { manifest, video } of clips) {
    if (!fs.existsSync(video)) {
      uploads.set(manifest.name, { error: `${video} not found` });
      continue;
    }
    console.log(`Uploading ${manifest.name} (cached when fresh)...`);
    uploads.set(manifest.name, await ensureUpload(manifest.name, video, cache));
  }

  const results: ConfigRun[] = [];
  for (const [i, config] of args.configs.entries()) {
    const label = configLabel(config, args.compare ? i : undefined);
    console.log(`\nConfig ${label}`);
    const rows: ClipRow[] = [];
    for (const { manifest } of clips) {
      const row = await evalClip(manifest, uploads.get(manifest.name)!, config, args.runs);
      console.log(`  ${manifest.name}: ${row.skipped ? "skipped" : row.pass ? "pass" : "FAIL"}`);
      rows.push(row);
    }
    const run: ConfigRun = { label, config, runsPerClip: args.runs, clips: rows };
    const s = summarize(run);
    console.log(`  ${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped`);
    results.push(run);
  }
  const { jsonPath, mdPath } = writeReport(results);
  console.log(`\nReport: ${mdPath}\n        ${jsonPath}`);
}

main().catch((e: unknown) => {
  console.error(`eval: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
