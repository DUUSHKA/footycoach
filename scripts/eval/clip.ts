import fs from "node:fs";
import path from "node:path";
import { getPlayer, getPros, getTechnique } from "@/content";
import { ClipManifestSchema, type ClipManifest } from "@/eval/manifest.schema";
import { withOverrides } from "@/lib/engine/config/models";
import { generateJson } from "@/lib/engine/gemini";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { runAnalysis, type RunDeps } from "@/lib/engine/run";
import type { Profile } from "@/lib/store/types";
import type { EvalConfig } from "./args";
import type { ClipRow } from "./report";
import { baselineMedian, clipPasses } from "./score";

export const CLIPS_DIR = "eval/clips";

export interface LoadedClip {
  manifest: ClipManifest;
  video: string;
}

/** clip.mp4, else clip.mov (iPhone), else clip.mp4 so a missing clip is reported by that name. */
function clipVideo(clipDir: string): string {
  const mov = path.join(clipDir, "clip.mov");
  const mp4 = path.join(clipDir, "clip.mp4");
  return !fs.existsSync(mp4) && fs.existsSync(mov) ? mov : mp4;
}

/** Valid manifests, plus one message per clip whose manifest could not be read. */
export function loadManifests(
  only?: string[],
  dir = CLIPS_DIR,
): { clips: LoadedClip[]; bad: { name: string; message: string }[] } {
  const clips: LoadedClip[] = [];
  const bad: { name: string; message: string }[] = [];
  if (!fs.existsSync(dir)) return { clips, bad };
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith(".")) continue;
    if (only && !only.includes(d.name)) continue;
    const file = path.join(dir, d.name, "manifest.json");
    if (!fs.existsSync(file)) continue;
    try {
      const parsed = ClipManifestSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
      if (parsed.success) clips.push({ manifest: parsed.data, video: clipVideo(path.join(dir, d.name)) });
      else {
        const i = parsed.error.issues[0];
        bad.push({ name: d.name, message: `${i.path.join(".") || "manifest"}: ${i.message}` });
      }
    } catch (e) {
      bad.push({ name: d.name, message: e instanceof Error ? e.message : String(e) });
    }
  }
  return { clips, bad };
}

const emptyRow = {
  analyses: 0,
  inputTokens: 0,
  outputTokens: 0,
  byModel: {},
};

export function errorRow(name: string, message: string): ClipRow {
  return {
    ...emptyRow,
    name,
    case: "unknown",
    expectedStatus: "-",
    majorityStatus: "error",
    pass: false,
    reasons: [message],
  };
}

/** Consistency clips: not evaluated before phase 3, so no upload and no spend. */
export function skippedRow(manifest: ClipManifest): ClipRow {
  return {
    ...emptyRow,
    name: manifest.name,
    case: manifest.case,
    expectedStatus: manifest.expected.status,
    majorityStatus: null,
    baselineMedian: baselineMedian(manifest),
    pass: false,
    skipped: true,
    reasons: clipPasses(manifest, []).reasons,
  };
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

export interface EvalClipDeps {
  runAnalysis: typeof runAnalysis;
  generate: typeof generateJson;
  content: RunDeps["content"];
}

const defaultDeps: EvalClipDeps = {
  runAnalysis,
  generate: generateJson,
  content: { getTechnique, getPros, getPlayer },
};

export async function evalClip(
  manifest: ClipManifest,
  upload: { fileUri: string; mimeType: string } | { error: string },
  config: EvalConfig,
  runs: number,
  deps: EvalClipDeps = defaultDeps,
): Promise<ClipRow> {
  if (manifest.case === "consistency") return skippedRow(manifest);
  const base = {
    name: manifest.name,
    case: manifest.case,
    expectedStatus: manifest.expected.status,
    baselineMedian: baselineMedian(manifest),
  };
  if ("error" in upload) {
    return { ...emptyRow, ...base, majorityStatus: "error", pass: false, reasons: [`upload failed: ${upload.error}`] };
  }
  // Tally tokens by the model each call used (pre-checks and main differ in price).
  const byModel: ClipRow["byModel"] = {};
  const generate: typeof generateJson = async (args) => {
    const r = await deps.generate(args);
    if (r.usage) {
      const t = (byModel[args.model] ??= { in: 0, out: 0 });
      t.in += r.usage.inputTokens;
      t.out += r.usage.outputTokens;
    }
    return r;
  };
  const runDeps: RunDeps = { generate, config: withOverrides(config), content: deps.content };
  const outcomes: AnalysisOutcome[] = [];
  const signals: { slowMoFactor: number | null }[] = [];
  const diagnostics = new Set<string>();
  let crashed = 0;
  for (let i = 0; i < runs; i++) {
    try {
      const r = await deps.runAnalysis(
        {
          mode: "single",
          techniqueId: manifest.techniqueId,
          fileUri: upload.fileUri,
          mimeType: upload.mimeType,
          durationSec: manifest.durationSec ?? null,
          measurements: null,
          profile: evalProfile(manifest.level),
        },
        runDeps,
      );
      // Mode "single" above (consistency clips are skipped), so the result is single-rep.
      outcomes.push(r.outcome as AnalysisOutcome);
      signals.push(r.signals);
      for (const d of r.diagnostics) diagnostics.add(d);
    } catch (e) {
      // One broken analysis must not stop the eval.
      crashed++;
      outcomes.push({ status: "error", message: e instanceof Error ? e.message : String(e) });
      signals.push({ slowMoFactor: null });
    }
  }
  const v = clipPasses(manifest, outcomes, signals);
  const errors = outcomes.flatMap((o) => (o.status === "error" ? [o.message] : []));
  const reasons = errors.length && !v.pass ? [...v.reasons, `errors: ${[...new Set(errors)].join("; ")}`] : [...v.reasons];
  // Raw failure text (e.g. an API rejecting the agentic field) so the saved report shows the cause.
  if (diagnostics.size) reasons.push(`diagnostics: ${[...diagnostics].join("; ")}`);
  const tokens = Object.values(byModel);
  return {
    ...base,
    majorityStatus: v.majorityStatus,
    medianScore: v.medianScore,
    contactHit: v.contactHit,
    pass: v.pass,
    skipped: v.skipped,
    reasons,
    analyses: outcomes.length - crashed,
    crashed,
    inputTokens: tokens.reduce((n, t) => n + t.in, 0),
    outputTokens: tokens.reduce((n, t) => n + t.out, 0),
    byModel,
  };
}
