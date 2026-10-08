import { ENGINE_CONFIG, type VideoProcessing } from "@/lib/engine/config/models";

export interface EvalConfig {
  mainModel: string;
  videoProcessing: VideoProcessing;
}

export interface EvalArgs {
  configs: EvalConfig[];
  compare: boolean;
  runs: number;
  only?: string[];
}

/** Addendum configs A, B, C. */
export const COMPARE_CONFIGS: EvalConfig[] = [
  { mainModel: "gemini-3.8-flash", videoProcessing: "fixedFps" },
  { mainModel: "gemini-3.8-flash", videoProcessing: "agentic" },
  { mainModel: "gemini-3.1-pro-preview", videoProcessing: "fixedFps" },
];

export function configLabel(c: EvalConfig, index?: number): string {
  const letter = index === undefined ? "" : `${String.fromCharCode(65 + index)}-`;
  return `${letter}${c.mainModel}-${c.videoProcessing}`;
}

function isVideo(v: string): v is VideoProcessing {
  return v === "fixedFps" || v === "agentic";
}

export function parseArgs(argv: string[]): EvalArgs {
  let model: string | undefined;
  let video: VideoProcessing | undefined;
  let compare = false;
  let runs = 3;
  let only: string[] | undefined;
  const value = (i: number, flag: string): string => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new Error(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--compare") compare = true;
    else if (a === "--model") model = value(i++, a);
    else if (a === "--video") {
      const v = value(i++, a);
      if (!isVideo(v)) throw new Error(`--video must be fixedFps or agentic, got "${v}"`);
      video = v;
    } else if (a === "--runs") {
      const v = value(i++, a);
      runs = Number(v);
      if (!Number.isInteger(runs) || runs < 1) throw new Error(`--runs must be a positive integer, got "${v}"`);
    } else if (a === "--only") {
      only = value(i++, a).split(",").map((s) => s.trim()).filter(Boolean);
      if (!only.length) throw new Error("--only needs at least one clip name");
    } else throw new Error(`Unknown argument "${a}"`);
  }
  if (compare && (model || video)) throw new Error("--compare cannot be combined with --model or --video");
  const configs = compare
    ? COMPARE_CONFIGS.map((c) => ({ ...c }))
    : [{ mainModel: model ?? ENGINE_CONFIG.main.id, videoProcessing: video ?? ENGINE_CONFIG.videoProcessing }];
  return { configs, compare, runs, ...(only ? { only } : {}) };
}
