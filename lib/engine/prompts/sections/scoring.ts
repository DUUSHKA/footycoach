import "server-only";
import { levelConfig } from "@/lib/engine/config/levels";
import type { PromptCtx } from "../types";
import { levelLabel } from "./context";

export const scaleSection = (ctx: PromptCtx): string => {
  const l = levelLabel(ctx.level);
  return `SCORING SCALE — calibrated for ${l} level:
- 0-20: Wrong technique or completely unrecognisable
- 21-40: Major fundamental errors — wrong body shape, no understanding
- 41-55: Poor execution for this level — significant errors in most phases
- 56-69: Below expectations for ${l} — correct intent but key details missing
- 70-79: Meets ${l} standard — solid execution with 1-2 fixable issues
- 80-89: Exceeds ${l} standard — clean execution, approaching next level
- 90-100: Outstanding for any level — genuinely exceptional technique

LEVEL-SPECIFIC SCORING ANCHOR (use this):
• ${levelConfig(ctx.level).anchor}`;
};

export const antiInflationSection = (): string =>
  "ANTI-INFLATION: Score what you see in THIS video. Each session is scored independently. Same errors as before = same or lower score.";

export const filmingNoteSection = (): string =>
  "FILMING NOTE: For shooting techniques the goal does NOT need to be in frame. Focus on body mechanics — hip rotation, plant foot, follow-through. Side-on angle is always best.";

export const checklistSection = (ctx: PromptCtx): string =>
  `TECHNIQUE-SPECIFIC CHECKLIST for ${ctx.technique.name}:
${ctx.technique.checklist.map((c, i) => `${i + 1}. ${c}`).join("\n")}`;

export const phasesSection = (ctx: PromptCtx): string =>
  `PHASES TO SCORE: ${ctx.technique.phases.join(", ")}`;
