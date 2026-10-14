import "server-only";
import { z } from "zod";
import { getPlayer, getPros, getTechnique } from "@/content";

export const DIAGRAM_LABELS = ["Plant foot", "Hip position", "Contact point", "Follow-through", "Body shape", "Head position"] as const;

export const DiagramSchema = z.object({
  title: z.string(),
  checkpoints: z
    .array(
      z.object({
        label: z.enum(DIAGRAM_LABELS),
        proTechnique: z.string(),
        playerFocus: z.string(),
        phase: z.string(),
        score: z.number().int().min(0).max(100),
      }),
    )
    .length(6),
  keyDifference: z.string(),
  visualCue: z.string(),
});
export type Diagram = z.infer<typeof DiagramSchema>;

const WEAK_BELOW = 65;

export function diagramSystemPrompt(): string {
  return [
    "You are an elite soccer coach comparing a player's technique, as seen in one video frame, with a professional's technique.",
    `Give exactly six checkpoints, one for each of: ${DIAGRAM_LABELS.join(", ")}.`,
    "For each: what the professional does (proTechnique), what the player should focus on (playerFocus), the phase it belongs to, and a score from 0 to 100 for how close the player is in this frame.",
    "Compare what is visible in the frame with the professional's technique. If a body part isn't visible, say so and score 50.",
    "Also give a short title, the single key difference, and a visual cue: one feel-based image the player can hold in mind.",
    "Keep every field to one or two plain sentences.",
  ].join(" ");
}

export interface DiagramInput {
  techniqueId: string;
  proId: string;
  phaseScores: Record<string, number>;
}

/** User text for the diagram call, from server content plus the browser's phase scores; null for an unknown technique or pro. */
export function diagramUserText({ techniqueId, proId, phaseScores }: DiagramInput): string | null {
  const technique = getTechnique(techniqueId);
  const pro = getPros(techniqueId, "all").pros.find((p) => p.id === proId);
  if (!technique || !pro) return null;
  const name = getPlayer(pro.playerId)?.name ?? "the reference pro";
  const entries = Object.entries(phaseScores);
  const weak = entries.filter(([, s]) => s < WEAK_BELOW).map(([p, s]) => `${p} (${s})`);
  const m = pro.mechanics;
  return [
    `Technique: ${technique.name}`,
    `Professional: ${name} (${pro.style})`,
    `Pro mechanics: body lean: ${m.bodyLean}; hip rotation: ${m.hipRotation}; arm position: ${m.armPosition}; head position: ${m.headPosition}`,
    `Pro cues: ${pro.cues.slice(0, 4).join("; ")}`,
    `Player phase scores: ${entries.map(([p, s]) => `${p} ${s}`).join(", ") || "none"}`,
    `Weak phases: ${weak.join(", ") || "none"}`,
    `Body parts to cover: ${DIAGRAM_LABELS.join(", ")}`,
    "Compare what is visible in the attached frame with the professional's technique.",
  ].join("\n");
}
