import "server-only";
import type { z } from "zod";
import { applyLevel, gate } from "@/lib/engine/postprocess";
import { SINGLE_PRECHECKS, type Precheck } from "@/lib/engine/prechecks";
import { SINGLE_SECTIONS, type PromptSection } from "@/lib/engine/prompts/single";
import { SingleResultSchema, type AnalysisOutcome, type SingleResult } from "@/lib/engine/result";

export interface RunCtx {
  techniqueId: string;
  level: string;
}

export interface ModeConfig<R> {
  id: "single" | "consistency" | "sequence" | "shot";
  prechecks: Precheck<unknown>[];
  sections: PromptSection[];
  schema: z.ZodType<R>;
  postProcess(raw: R, ctx: RunCtx): AnalysisOutcome;
}

export const SINGLE_MODE: ModeConfig<SingleResult> = {
  id: "single",
  prechecks: [...SINGLE_PRECHECKS] as Precheck<unknown>[],
  sections: SINGLE_SECTIONS,
  schema: SingleResultSchema,
  postProcess: (raw, ctx) => gate(applyLevel(raw, ctx.level), ctx.techniqueId),
};
