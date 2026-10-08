import type { AnalysisOutcome, SingleResult } from "@/lib/engine/result";
import type { Measurements } from "@/lib/measure/types";

export const single = (over: Partial<SingleResult> = {}): SingleResult => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  insufficientEvidence: false,
  checklistItemsVisible: 5,
  confidenceScore: 80,
  confidenceReason: "Clear side-on view",
  overallScore: 72,
  phaseScores: { "Run-up": 70, "Plant foot": 65 },
  contactAt: "0:02",
  timingAnalysis: { observation: "ok", score: 70, tip: "wait" },
  ballContact: { zone: "centre", surface: "laces", quality: "clean", score: 75, feedback: "good" },
  summary: "Solid.",
  strengths: ["Good balance"],
  proSimilarities: ["Head still like the pro"],
  improvements: [
    { phase: "Plant foot", issue: "Plant foot too far", fix: "Plant closer to the ball", proComparison: "Pro plants close", timestamp: "0:04" },
    { phase: "Follow-through", issue: "Short follow-through", fix: "Swing through the ball", proComparison: "Pro finishes high", timestamp: "0:06" },
  ],
  bodyMechanics: { bodyLean: "a", hipRotation: "b", armPosition: "c", headPosition: "d" },
  keyDeltas: ["a"],
  replayCues: [{ timestamp: "0:05", label: "Plant moment", observation: "Plant lands late", tip: "Plant earlier" }],
  whatWouldMake90: "More hip drive.",
  focusDrill: { name: "Wall curls", description: "Curl against a wall", reps: "3x10" },
  personalizedTip: "Relax your ankle.",
  nextStep: "Film from the side.",
  ...over,
});

export const measurements = (): Measurements => ({
  actionTimeSec: 2,
  torsoLeanSetup: 5,
  torsoLeanAction: 12,
  torsoLeanFollow: 20,
  leftKneeAction: 140,
  rightKneeAction: null,
  twistAction: 30,
  armSpreadAction: 1.3,
  headTiltAction: 10,
  framesTracked: 40,
  framesTotal: 50,
});

export const okOutcome = (over: Partial<SingleResult> = {}, extra: { matchedProId?: string; measurements?: Measurements } = {}): AnalysisOutcome => ({
  status: "ok",
  result: { ...single(over), ...extra },
});

export const refilmOutcome = (): AnalysisOutcome => ({
  status: "refilm",
  reason: "The ball was out of frame.",
  filmingTips: ["Film from the side", "Keep the ball in frame", "Use good light", "Hold the phone still", "Fifth tip"],
  result: single({ confidenceScore: 40 }),
});
