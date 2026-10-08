import "server-only";
import { z } from "zod";
import type { Player, Pro } from "@/content/schema";
import { levelConfig } from "@/lib/engine/config/levels";
import type { PromptCtx } from "@/lib/engine/prompts/types";

/** Pre-check prompts need the pros, and the pros' players for display names. */
export type PrecheckCtx = PromptCtx & { pros: Pro[]; players: Player[] };

export interface Precheck<T> {
  id: "slowMo" | "wrongTechnique" | "proScores";
  prompt(ctx: PrecheckCtx): string;
  schema: z.ZodType<T>;
}

const confidence = z.number().int().min(0).max(100);

const SlowMoSchema = z.object({
  isSlowMo: z.boolean(),
  estimatedFactor: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]),
  confidence,
  reason: z.string(),
});
export type SlowMoResult = z.infer<typeof SlowMoSchema>;

const WrongTechniqueSchema = z.object({
  isCorrectTechnique: z.boolean(),
  detectedTechnique: z.string(),
  confidence,
  reason: z.string(),
});
export type WrongTechniqueResult = z.infer<typeof WrongTechniqueSchema>;

const ProScoresSchema = z.object({
  scores: z.record(z.string(), confidence),
  matchedProId: z.string(),
  reasoning: z.string(),
});
export type ProScoresResult = z.infer<typeof ProScoresSchema>;

export const slowMoCheck: Precheck<SlowMoResult> = {
  id: "slowMo",
  schema: SlowMoSchema,
  prompt: () => `Watch the first 2-3 seconds of this video. Is it recorded in slow motion?

Signs of slow motion:
- Movement appears unnaturally slow compared to real life
- Hair, clothing, or grass moves in slow motion
- Ball travels slowly through the air
- Human limbs move slower than normal speed

Give estimatedFactor as 2, 4 or 8 for the slow-motion factor, or 1 if the video is not slow motion. confidence is 0-100. reason is one sentence.`,
};

export const wrongTechniqueCheck: Precheck<WrongTechniqueResult> = {
  id: "wrongTechnique",
  schema: WrongTechniqueSchema,
  prompt: ({ technique }) => `Watch this video carefully. Is the person performing: "${technique.name}"?

Definition: ${technique.checklist.slice(0, 3).join(". ")}.

Be strict only for completely different techniques (e.g. shooting when dribbling expected).
Do NOT flag imperfect attempts or variations as wrong.

Set isCorrectTechnique to false only when it is clearly a different technique. detectedTechnique is what you see. confidence is 0-100. reason is one sentence.`,
};

export const proScoresCheck: Precheck<ProScoresResult> = {
  id: "proScores",
  schema: ProScoresSchema,
  prompt: ({ technique, pros, players }) => {
    const nameOf = (p: Pro) => players.find((pl) => pl.id === p.playerId)?.name ?? p.playerId;
    const list = pros
      .map((p) => `${p.id}: ${nameOf(p)} — ${p.style}. Key cues: ${p.cues.slice(0, 3).join("; ")}`)
      .join("\n");
    return `Watch this video of a player performing: ${technique.name}.

For each pro listed, score how closely the player's mechanics match that pro's style (0-100).
- 70-100: Strong similarity
- 40-69: Some similarities
- 10-39: Little similarity

${list}

Score EVERY pro with a different value — do not give multiple pros the same score or leave any as 0 unless completely absent.

scores maps each pro id above to its score. matchedProId is the best matching pro id. reasoning is one sentence.`;
  },
};

/** Pre-checks for the single-rep flow, in old-engine order. */
export const SINGLE_PRECHECKS = [slowMoCheck, wrongTechniqueCheck, proScoresCheck] as const;

/** Pro scoring only makes sense when there is something to compare. */
export const shouldRunProScores = (pros: Pro[]): boolean => pros.length >= 2;

export function slowMoFactorFrom(r: SlowMoResult | null): number | null {
  if (!r || !r.isSlowMo || r.confidence < 60) return null;
  return r.estimatedFactor || 2;
}

export function isWrongTechnique(r: WrongTechniqueResult | null, level: string): boolean {
  if (!r || r.isCorrectTechnique) return false;
  return r.confidence >= levelConfig(level).wrongTechniqueThreshold;
}

export function pickPro(r: ProScoresResult | null, pros: Pro[]): string | undefined {
  if (!r) return undefined;
  const valid = new Set(pros.map((p) => p.id));
  if (valid.has(r.matchedProId)) return r.matchedProId;
  let best: string | undefined;
  let bestScore = -Infinity;
  for (const [id, score] of Object.entries(r.scores)) {
    if (valid.has(id) && score > bestScore) {
      best = id;
      bestScore = score;
    }
  }
  return best;
}
