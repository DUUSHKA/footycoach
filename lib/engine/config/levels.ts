import "server-only";
import type { Level } from "@/content/schema";

export interface LevelConfig {
  boost: number;
  wrongTechniqueThreshold: number;
  phaseFloor: number;
  /** What a typical good rep at this level should score. */
  expectation: string;
  /** Level-specific scoring anchor line for the prompt. */
  anchor: string;
}

export const LEVELS: Record<Level, LevelConfig> = {
  beginner: {
    boost: 15,
    wrongTechniqueThreshold: 50,
    phaseFloor: 40,
    expectation: "Right shape plus effort = 65-75.",
    anchor: "Beginner: 65-75 with effort.",
  },
  intermediate: {
    boost: 8,
    wrongTechniqueThreshold: 65,
    phaseFloor: 30,
    expectation: "Good shape with fixable errors = 65-75.",
    anchor: "Intermediate: 65-75.",
  },
  advanced: {
    boost: 4,
    wrongTechniqueThreshold: 75,
    phaseFloor: 20,
    expectation: "Clean execution = 70-78.",
    anchor: "Advanced: 70-78.",
  },
  semi_pro: {
    boost: 0,
    wrongTechniqueThreshold: 82,
    phaseFloor: 10,
    expectation: "Good = 65-75; 80+ only if genuinely impressive.",
    anchor: "Semi-pro: average 55-65, 75+ is good.",
  },
  professional: {
    boost: 0,
    wrongTechniqueThreshold: 88,
    phaseFloor: 5,
    expectation: "Excellent = 75-85; only elite is 90+.",
    anchor: "Professional: competent 50-62, 70+ is impressive.",
  },
  elite: {
    boost: 0,
    wrongTechniqueThreshold: 92,
    phaseFloor: 0,
    expectation: "Absolute scoring; 70 = genuinely excellent.",
    anchor: "Elite: most reps 45-65, flawless 70+.",
  },
};

export function levelConfig(level: string): LevelConfig {
  return Object.hasOwn(LEVELS, level) ? LEVELS[level as Level] : LEVELS.intermediate;
}
