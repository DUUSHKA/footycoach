import "server-only";
import type { Player, Pro, Technique } from "@/content/schema";
import type { VideoProcessing } from "@/lib/engine/config/models";
import type { Measurements } from "@/lib/measure/types";
import type { ShotMode } from "@/lib/shot/ids";
import type { Profile } from "@/lib/store/types";

export interface PromptCtx {
  technique: Technique;
  profile?: Profile;
  level: string;
  pro?: Pro;
  proPlayer?: Player;
  previous?: { score: number; createdAt: string; nextStep?: string; count: number };
  slowMoFactor: number | null;
  measurements: Measurements | null;
  videoProcessing: VideoProcessing;
  /** Sequence mode only: the technique catalogue and the player's ordered hints (ids). */
  sequence?: { catalogue: { id: string; name: string; category: string }[]; hints: string[] };
  /** Shot mode only: the player's shot mode and distance in metres (null when not given). */
  shot?: { mode: ShotMode; distanceM: number | null };
}

/** Returns the section text, or null to omit the section. */
export type PromptSection = (ctx: PromptCtx) => string | null;
