import "server-only";

// Checked 2026-10-08 against Google's own pages:
//  - https://ai.google.dev/gemini-api/docs/models  (gemini-3.8-flash stable; gemini-3.5-flash-lite stable)
//  - https://ai.google.dev/gemini-api/docs/pricing (USD per 1M tokens, standard paid tier)
//      gemini-3.8-flash:      in $0.75 / out $3.75 through 2026-12-31; $1.50 / $7.50 from 2027-01-01
//      gemini-3.5-flash-lite: in $0.30 / out $2.50
//      gemini-3.1-pro-preview: in $2 / out $12 (<=200k-token prompt tier; $4 / $18 above, clips are far below)
//  - https://ai.google.dev/gemini-api/docs/video-understanding (agentic processing)
// The 3.8 Flash price doubles on 2027-01-01: costs below are the current ones, so
// update them at the 2027-01-08 review (or earlier).

export type VideoProcessing = "fixedFps" | "agentic";

export interface ModelConfig {
  id: string;
  /** ISO date by which the id and prices must be re-checked. */
  reviewBy: string;
  costPerMTokIn: number;
  costPerMTokOut: number;
}

export interface EngineConfig {
  main: ModelConfig;
  precheck: ModelConfig;
  videoProcessing: VideoProcessing;
  videoProcessingReviewBy: string;
}

export const ENGINE_CONFIG: EngineConfig = {
  main: { id: "gemini-3.8-flash", reviewBy: "2027-01-08", costPerMTokIn: 0.75, costPerMTokOut: 3.75 },
  precheck: { id: "gemini-3.5-flash-lite", reviewBy: "2027-01-08", costPerMTokIn: 0.3, costPerMTokOut: 2.5 },
  videoProcessing: "fixedFps",
  videoProcessingReviewBy: "2027-01-08",
};

/**
 * Fields spread into the video part when videoProcessing is "agentic".
 * Google's video-understanding page documents `"processing": "agentic"` on the
 * video part, but only for the Interactions API (`/v1beta/interactions`). It does
 * not document an agentic option for generateContent. Third-party sources suggest
 * `mediaProcessing: "AGENTIC"` there.
 * UNVERIFIED: confirm on first live call (field name and shape for generateContent).
 * Agentic mode cannot be combined with fps or clipping (static mode only).
 */
export const AGENTIC_VIDEO_PART: Record<string, unknown> = { mediaProcessing: "AGENTIC" };

/** Main model + video processing for one eval configuration. */
export interface EvalCompareConfig {
  mainModel: string;
  videoProcessing: VideoProcessing;
}

/** Addendum configs A, B, C for `npm run eval -- --compare`. Review with ENGINE_CONFIG. */
export const EVAL_COMPARE_CONFIGS: readonly EvalCompareConfig[] = [
  { mainModel: "gemini-3.8-flash", videoProcessing: "fixedFps" },
  { mainModel: "gemini-3.8-flash", videoProcessing: "agentic" },
  { mainModel: "gemini-3.1-pro-preview", videoProcessing: "fixedFps" },
];

/** Prices (USD per 1M tokens) for eval-only models that ENGINE_CONFIG doesn't use. */
export const EXTRA_MODEL_PRICES: Record<string, Omit<ModelConfig, "id">> = {
  "gemini-3.1-pro-preview": { reviewBy: "2027-01-08", costPerMTokIn: 2, costPerMTokOut: 12 },
};

/** Copy of the config with eval overrides applied. Never mutates ENGINE_CONFIG. */
export function withOverrides(o: { mainModel?: string; videoProcessing?: VideoProcessing }): EngineConfig {
  return {
    ...ENGINE_CONFIG,
    main: o.mainModel ? { ...ENGINE_CONFIG.main, id: o.mainModel } : { ...ENGINE_CONFIG.main },
    precheck: { ...ENGINE_CONFIG.precheck },
    videoProcessing: o.videoProcessing ?? ENGINE_CONFIG.videoProcessing,
  };
}
