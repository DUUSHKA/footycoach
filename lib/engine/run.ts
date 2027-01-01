import "server-only";
import type { getPlayer, getPros, getTechnique, listTechniques } from "@/content";
import { fpsForClip } from "@/lib/engine/config/fps";
import type { ENGINE_CONFIG } from "@/lib/engine/config/models";
import type { GenerateArgs, generateJson, GenerateResult, Usage } from "@/lib/engine/gemini";
import { modeConfig, type AnyOutcome, type ModeId } from "@/lib/engine/modes";
import {
  isWrongTechnique,
  pickPro,
  shouldRunProScores,
  slowMoFactorFrom,
  type PrecheckCtx,
  type ProScoresResult,
  type SlowMoResult,
  type WrongTechniqueResult,
} from "@/lib/engine/prechecks";
import { buildPrompt, type PromptCtx } from "@/lib/engine/prompts/single";
import type { Measurements } from "@/lib/measure/types";
import type { ShotMode } from "@/lib/shot/ids";
import type { Profile } from "@/lib/store/types";

export interface AnalyzeInput {
  mode: ModeId;
  techniqueId: string;
  fileUri: string;
  mimeType: string;
  durationSec: number | null;
  measurements: Measurements | null;
  profile?: Profile;
  previous?: PromptCtx["previous"];
  /** Sequence mode only: the player's ordered technique ids. */
  hints?: string[];
  /** Shot mode only (required there): the player's shot mode and distance in metres. */
  shot?: { mode: ShotMode; distanceM: number | null };
}

export interface RunDeps {
  generate: typeof generateJson;
  config: typeof ENGINE_CONFIG;
  content: {
    getTechnique: typeof getTechnique;
    getPros: typeof getPros;
    getPlayer: typeof getPlayer;
    listTechniques: typeof listTechniques;
  };
}

export interface RunOutput {
  outcome: AnyOutcome;
  usage: Usage;
  calls: number;
  signals: { slowMoFactor: number | null; fps: number | null };
  /** Raw technical failure text for logs and the eval report; never shown to users. */
  diagnostics: string[];
}

const FAILURE_MESSAGES: Record<"http" | "empty" | "schema" | "timeout", string> = {
  schema: "The analysis came back incomplete. Try again.",
  timeout: "The analysis took too long. Try again.",
  http: "The analysis service had a problem. Try again.",
  empty: "The analysis service had a problem. Try again.",
};

export async function runAnalysis(input: AnalyzeInput, deps: RunDeps): Promise<RunOutput> {
  const mode = modeConfig(input.mode);
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  let calls = 0;
  const signals: RunOutput["signals"] = { slowMoFactor: null, fps: null };
  const diagnostics: string[] = [];
  const done = (outcome: AnyOutcome): RunOutput => ({ outcome, usage, calls, signals, diagnostics });

  async function call<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>> {
    calls++;
    const r = await deps.generate(args);
    if (r.usage) {
      usage.inputTokens += r.usage.inputTokens;
      usage.outputTokens += r.usage.outputTokens;
    }
    return r;
  }

  // Sequence and shot modes have no chosen technique: the mode's placeholder stands in (prompt context only).
  const technique = mode.needsTechnique ? deps.content.getTechnique(input.techniqueId) : mode.placeholderTechnique;
  if (!technique) return done({ status: "error", message: "Unknown technique." });
  // Sequence mode: the whole catalogue goes into the prompt.
  const sequence: PromptCtx["sequence"] =
    mode.id === "sequence"
      ? {
          catalogue: deps.content.listTechniques().map(({ id, name, category }) => ({ id, name, category })),
          hints: input.hints ?? [],
        }
      : undefined;
  // Shot mode: the player's choice is required, never defaulted (the result would silently say "open play").
  const shot = mode.id === "shot" ? input.shot : undefined;
  if (mode.id === "shot" && !shot) return done({ status: "error", message: "Choose a shot mode." });

  const level = input.profile?.level ?? "intermediate";
  const { pros } = mode.usesPros
    ? deps.content.getPros(input.techniqueId, input.profile?.proGender ?? "all")
    : { pros: [] };
  const players = pros.flatMap((p) => deps.content.getPlayer(p.playerId) ?? []);
  const base = {
    technique,
    profile: input.profile,
    level,
    previous: input.previous,
    measurements: mode.usesMeasurements ? input.measurements : null,
    sequence,
    shot,
  };

  // Pre-checks: parallel, precheck model, always static video, no fps. A failure counts as no signal.
  const preCtx: PrecheckCtx = { ...base, slowMoFactor: null, videoProcessing: "fixedFps", pros, players };
  const checks = mode.prechecks.filter((c) => c.id !== "proScores" || shouldRunProScores(pros));
  const settled = await Promise.all(
    checks.map(async (c) => {
      const r = await call({
        model: deps.config.precheck.id,
        fileUri: input.fileUri,
        mimeType: input.mimeType,
        prompt: c.prompt(preCtx),
        fps: null,
        videoProcessing: "fixedFps",
        schema: c.schema,
      });
      if (!r.ok) {
        console.error(`[engine] pre-check ${c.id} failed (${r.kind}): ${r.message}`);
        return [c.id, null, `${c.id}: ${r.kind} ${r.message}`] as const;
      }
      return [c.id, r.value, null] as const;
    }),
  );
  for (const [, , problem] of settled) if (problem) diagnostics.push(problem);
  const pre = Object.fromEntries(settled.map(([id, value]) => [id, value]));
  const slowMo = (pre.slowMo ?? null) as SlowMoResult | null;
  const wrong = (pre.wrongTechnique ?? null) as WrongTechniqueResult | null;
  const proScores = (pre.proScores ?? null) as ProScoresResult | null;

  // A pre-check flag alone never rejects a clip: it misfires on correct technique
  // (seen live on side-on clips). The main analysis must agree.
  const preFlagged = wrong !== null && isWrongTechnique(wrong, level);

  signals.slowMoFactor = slowMoFactorFrom(slowMo);
  const fixedFps = deps.config.videoProcessing === "fixedFps";
  if (fixedFps) {
    const fps = fpsForClip(input.durationSec, signals.slowMoFactor);
    const floor = Math.max(mode.minFps ?? 0, (mode.minRealFps ?? 0) / (signals.slowMoFactor ?? 1));
    signals.fps = floor > 0 ? Math.max(fps ?? 0, floor) : fps;
  }

  const matchedProId = pickPro(proScores, pros);
  const pro = pros.find((p) => p.id === matchedProId) ?? pros[0];
  const ctx: PromptCtx = {
    ...base,
    pro,
    proPlayer: pro ? deps.content.getPlayer(pro.playerId) : undefined,
    slowMoFactor: signals.slowMoFactor,
    videoProcessing: deps.config.videoProcessing,
  };

  const main = await call({
    model: deps.config.main.id,
    fileUri: input.fileUri,
    mimeType: input.mimeType,
    prompt: buildPrompt(mode.sections, ctx),
    fps: signals.fps,
    videoProcessing: deps.config.videoProcessing,
    schema: mode.schema,
  });
  if (!main.ok) {
    console.error(`[engine] main call failed (${main.kind}): ${main.message}`);
    diagnostics.push(`${main.kind} ${main.message}`);
    return done({ status: "error", message: FAILURE_MESSAGES[main.kind] });
  }

  if (preFlagged && wrong) {
    if ((main.value as { wrongTechniqueDetected?: unknown }).wrongTechniqueDetected === true) {
      return done({
        status: "wrongTechnique",
        detected: wrong.detectedTechnique,
        reason: wrong.reason,
        confidence: wrong.confidence,
      });
    }
    diagnostics.push(
      `wrongTechnique: overruled — pre-check saw "${wrong.detectedTechnique}" (${wrong.confidence}) but the main analysis did not`,
    );
  }

  const raw = mode.beforePostProcess ? mode.beforePostProcess(main.value, technique) : main.value;
  const outcome = mode.postProcess(raw, { techniqueId: technique.id, level });
  mode.attach?.(outcome, {
    proScores: proScores?.scores ?? null,
    matchedProId,
    measurements: base.measurements,
    slowMoFactor: signals.slowMoFactor,
    shot,
  });
  return done(outcome);
}
