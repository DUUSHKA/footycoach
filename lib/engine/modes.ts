import "server-only";
import type { z } from "zod";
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
import { SingleResultSchema, type AnalysisOutcome, type SingleResult } from "@/lib/engine/result";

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
}

export const SINGLE_MODE: ModeConfig<SingleResult> = {
  id: "single",
  prechecks: [...SINGLE_PRECHECKS] as Precheck<unknown>[],
  sections: SINGLE_SECTIONS,
  schema: SingleResultSchema,
  postProcess: (raw, ctx) => gate(applyLevel(raw, ctx.level), ctx.techniqueId),
};

export const CONSISTENCY_MODE: ModeConfig<ConsistencyResult, AnalysisOutcome<StoredConsistencyResult>> = {
  id: "consistency",
  prechecks: [slowMoCheck, wrongTechniqueCheck] as Precheck<unknown>[],
  sections: CONSISTENCY_SECTIONS,
  schema: ConsistencyResultSchema,
  postProcess: consistencyPostProcess,
};
