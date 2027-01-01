import "server-only";
import type { z } from "zod";
import type { Technique } from "@/content/schema";
import { consistencyPostProcess } from "@/lib/engine/consistency/postprocess";
import { CONSISTENCY_SECTIONS } from "@/lib/engine/consistency/prompt";
import {
  ConsistencyResultSchema,
  type ConsistencyResult,
  type StoredConsistencyResult,
} from "@/lib/engine/consistency/result";
import { applyLevel, gate } from "@/lib/engine/postprocess";
import { SINGLE_PRECHECKS, slowMoCheck, wrongTechniqueCheck, type Precheck } from "@/lib/engine/prechecks";
import { SINGLE_SECTIONS, type PromptSection } from "@/lib/engine/prompts/single";
import { sequencePostProcess } from "@/lib/engine/sequence/postprocess";
import { SEQUENCE_SECTIONS } from "@/lib/engine/sequence/prompt";
import { shotPostProcess } from "@/lib/engine/shot/postprocess";
import { SHOT_SECTIONS } from "@/lib/engine/shot/prompt";
import {
  SHOT_TECHNIQUE,
  ShotResultSchema,
  type ShotResult,
  type StoredShotResult,
} from "@/lib/engine/shot/result";
import {
  SEQUENCE_TECHNIQUE,
  SequenceResultSchema,
  type SequenceResult,
  type StoredSequenceResult,
} from "@/lib/engine/sequence/result";
import {
  SingleResultSchema,
  type AnalysisOutcome,
  type SingleResult,
  type StoredResult,
} from "@/lib/engine/result";
import type { Measurements } from "@/lib/measure/types";
import type { ShotMode } from "@/lib/shot/ids";
import { shotFilmingTips } from "@/lib/shot/tips";

export interface RunCtx {
  techniqueId: string;
  level: string;
}

export interface ModeConfig<R, O = AnalysisOutcome> {
  id: "single" | "consistency" | "sequence" | "shot";
  prechecks: Precheck<unknown>[];
  sections: PromptSection[];
  schema: z.ZodType<R>;
  postProcess(raw: R, ctx: RunCtx): O;
  /** Pros are looked up for the prompt; matching one also needs the proScores pre-check. */
  usesPros: boolean;
  /** Pose measurements go into the prompt. */
  usesMeasurements: boolean;
  /**
   * The clip is one chosen technique. False: no technique is looked up and placeholderTechnique
   * stands in; whether the catalogue goes into the prompt is up to the mode (only sequence sends it).
   */
  needsTechnique: boolean;
  /** Main-call fps floor when videoProcessing is fixedFps (also replaces an omitted fps). */
  minFps?: number;
  /** Same floor, but per second of real movement: a 2x slow-motion clip needs half of it. */
  minRealFps?: number;
  /** Stands in for the technique when needsTechnique is false; prompt context only. */
  placeholderTechnique?: Technique;
  /** Adjust the model's result before post-processing. */
  beforePostProcess?(raw: R, technique: Technique): R;
  /** Attach what the server knows besides the model's result. Mutates the outcome's result. */
  attach?(outcome: O, extras: RunExtras): void;
}

export interface RunExtras {
  proScores: Record<string, number> | null;
  matchedProId: string | undefined;
  measurements: Measurements | null;
  /** From the slow-motion pre-check (null when not slow motion or unknown). */
  slowMoFactor: number | null;
  /** Shot mode only: what the player chose. */
  shot?: { mode: ShotMode; distanceM: number | null };
}

export const SINGLE_MODE: ModeConfig<SingleResult> = {
  id: "single",
  prechecks: [...SINGLE_PRECHECKS] as Precheck<unknown>[],
  sections: SINGLE_SECTIONS,
  schema: SingleResultSchema,
  postProcess: (raw, ctx) => gate(applyLevel(raw, ctx.level), ctx.techniqueId),
  usesPros: true,
  usesMeasurements: true,
  needsTechnique: true,
  // Space awareness (head up while carrying the ball) only applies to dribbling; for a
  // strike "head down" is correct, so drop it if the model returns it anyway.
  beforePostProcess: (raw, technique) =>
    technique.category === "dribbling" ? raw : { ...raw, spaceAwareness: undefined },
  attach(outcome, { proScores, matchedProId, measurements }) {
    if (outcome.status !== "ok" && outcome.status !== "refilm") return;
    if (proScores) outcome.result.proScores = proScores;
    if (matchedProId) outcome.result.matchedProId = matchedProId;
    if (measurements) outcome.result.measurements = measurements;
  },
};

export const CONSISTENCY_MODE: ModeConfig<ConsistencyResult, AnalysisOutcome<StoredConsistencyResult>> = {
  id: "consistency",
  prechecks: [slowMoCheck, wrongTechniqueCheck] as Precheck<unknown>[],
  sections: CONSISTENCY_SECTIONS,
  schema: ConsistencyResultSchema,
  postProcess: consistencyPostProcess,
  // Only the cues reach the prompt; no pro is matched or attached.
  usesPros: true,
  usesMeasurements: false,
  needsTechnique: true,
  // Plant to contact takes about 0.1 s. Live runs at 4 fps made up plant-foot errors; 24 fps missed reps.
  minRealFps: 10,
};

export const SEQUENCE_MODE: ModeConfig<SequenceResult, AnalysisOutcome<StoredSequenceResult>> = {
  id: "sequence",
  prechecks: [slowMoCheck] as Precheck<unknown>[],
  sections: SEQUENCE_SECTIONS,
  schema: SequenceResultSchema,
  postProcess: sequencePostProcess,
  usesPros: false,
  usesMeasurements: false,
  needsTechnique: false,
  placeholderTechnique: SEQUENCE_TECHNIQUE,
};

export const SHOT_MODE: ModeConfig<ShotResult, AnalysisOutcome<StoredShotResult>> = {
  id: "shot",
  prechecks: [slowMoCheck] as Precheck<unknown>[],
  sections: SHOT_SECTIONS,
  schema: ShotResultSchema,
  postProcess: shotPostProcess,
  usesPros: false,
  usesMeasurements: false,
  needsTechnique: false,
  // Ruling 5b-8: contact/arrival times need fine sampling; coarser fps quantises them at 0.17–0.5 s.
  minFps: 10,
  placeholderTechnique: SHOT_TECHNIQUE,
  attach(outcome, { slowMoFactor, shot }) {
    if (outcome.status !== "ok" && outcome.status !== "refilm") return;
    outcome.result.slowMoFactor = slowMoFactor;
    if (!shot) return;
    outcome.result.mode = shot.mode;
    outcome.result.distanceM = shot.distanceM;
    if (outcome.status === "refilm") outcome.filmingTips = shotFilmingTips(shot.mode);
  },
};

export type ModeId = "single" | "consistency" | "sequence" | "shot";
export type AnyOutcome = AnalysisOutcome<
  StoredResult | StoredConsistencyResult | StoredSequenceResult | StoredShotResult
>;
/** A mode as runAnalysis sees it: the raw result is opaque (the wrong-technique flag is read defensively). */
export type RunMode = ModeConfig<object, AnyOutcome>;

export function modeConfig(mode: ModeId): RunMode {
  if (mode === "sequence") return SEQUENCE_MODE as RunMode;
  if (mode === "shot") return SHOT_MODE as RunMode;
  return mode === "consistency" ? (CONSISTENCY_MODE as RunMode) : (SINGLE_MODE as RunMode);
}
