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
import {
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
  /** Pros are matched, scored and described in the prompt. */
  usesPros: boolean;
  /** Pose measurements go into the prompt. */
  usesMeasurements: boolean;
  /** The clip is one chosen technique (false: the whole catalogue goes into the prompt). */
  needsTechnique: boolean;
  /** Adjust the model's result before post-processing. */
  beforePostProcess?(raw: R, technique: Technique): R;
  /** Attach what the server knows besides the model's result. Mutates the outcome's result. */
  attach?(outcome: O, extras: RunExtras): void;
}

export interface RunExtras {
  proScores: Record<string, number> | null;
  matchedProId: string | undefined;
  measurements: Measurements | null;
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
  usesPros: false,
  usesMeasurements: false,
  needsTechnique: true,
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
};

export type ModeId = "single" | "consistency" | "sequence";
export type AnyOutcome = AnalysisOutcome<StoredResult | StoredConsistencyResult | StoredSequenceResult>;
/** A mode as runAnalysis sees it: the raw result is opaque (the wrong-technique flag is read defensively). */
export type RunMode = ModeConfig<object, AnyOutcome>;

export function modeConfig(mode: ModeId): RunMode {
  if (mode === "sequence") return SEQUENCE_MODE as RunMode;
  return mode === "consistency" ? (CONSISTENCY_MODE as RunMode) : (SINGLE_MODE as RunMode);
}
