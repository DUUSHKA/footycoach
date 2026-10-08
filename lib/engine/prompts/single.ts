import "server-only";
import {
  levelSection,
  previousSection,
  profileSection,
  proSection,
  roleSection,
} from "./sections/context";
import { ninetySection, requiredSection, timestampSection } from "./sections/output";
import {
  antiInflationSection,
  checklistSection,
  filmingNoteSection,
  phasesSection,
  scaleSection,
} from "./sections/scoring";
import type { PromptCtx, PromptSection } from "./types";

export type { PromptCtx, PromptSection } from "./types";

// Old-engine order, items 1-13 (item 1 carries the slow-mo note and measured mechanics).
export const SINGLE_SECTIONS: PromptSection[] = [
  roleSection,
  profileSection,
  previousSection,
  proSection,
  levelSection,
  scaleSection,
  antiInflationSection,
  filmingNoteSection,
  checklistSection,
  phasesSection,
  requiredSection,
  timestampSection,
  ninetySection,
];

export function buildPrompt(sections: PromptSection[], ctx: PromptCtx): string {
  return sections
    .map((s) => s(ctx))
    .filter((s): s is string => s !== null)
    .join("\n\n");
}
