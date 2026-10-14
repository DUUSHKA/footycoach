// Browser-safe: no server-only imports.
export const SEQUENCE_ID = "sequence";

export const SEQUENCE_PHASES = ["approach", "execution", "followThrough", "bodyShape", "timing"] as const;

export const SEQUENCE_PHASE_LABELS: Record<(typeof SEQUENCE_PHASES)[number], string> = {
  approach: "Approach",
  execution: "Execution",
  followThrough: "Follow-through",
  bodyShape: "Body shape",
  timing: "Timing",
};
