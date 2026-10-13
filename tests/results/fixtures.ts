import type { AnalysisOutcome, SingleResult } from "@/lib/engine/result";
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";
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

export const consistency = (over: Partial<StoredConsistencyResult> = {}): StoredConsistencyResult => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  confidenceScore: 78,
  confidenceReason: "All reps in frame",
  repsDetected: 3,
  reps: [
    { repNumber: 1, startTime: "0:01.0", endTime: "0:02.5", score: 64, quality: "decent", keyObservation: "Plant foot drifted wide" },
    { repNumber: 2, startTime: "0:03.0", endTime: "0:04.5", score: 81, quality: "clean", keyObservation: "Locked ankle through contact" },
    { repNumber: 3, startTime: "0:05.0", endTime: "0:06.5", score: 47, quality: "rough", keyObservation: "Leaned back on contact" },
  ],
  consistencyScore: 68,
  consistencyRating: "fairly consistent",
  bestRep: 2,
  worstRep: 3,
  whatVaries: ["Plant foot distance"],
  whatStaysSolid: ["Head over the ball"],
  varianceAnalysis: "The plant foot moves when you rush.",
  coachVerdict: "Same shape, the plant wanders.",
  focusDrill: { name: "Gate plants", description: "Plant between two cones", reps: "4x8" },
  nextStep: "Slow the run-up.",
  sessionScore: 69,
  ...over,
});

export const consistencyOk = (over: Partial<StoredConsistencyResult> = {}): AnalysisOutcome<StoredConsistencyResult> => ({
  status: "ok",
  result: consistency(over),
});

export const consistencyRefilm = (): AnalysisOutcome<StoredConsistencyResult> => ({
  status: "refilm",
  reason: "The reps were hard to tell apart.",
  filmingTips: ["Pause between reps"],
  result: consistency({ confidenceScore: 42 }),
});
