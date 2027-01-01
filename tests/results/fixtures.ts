import type { AnalysisOutcome, SingleResult } from "@/lib/engine/result";
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";
import type { StoredSequenceResult } from "@/lib/engine/sequence/result";
import type { StoredShotResult } from "@/lib/engine/shot/result";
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
  topFix: { phase: "Plant Foot", issue: "Your plant foot landed wide on rep 3", fix: "Land it level with the ball" },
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

const phases = (n: number) => ({ approach: n, execution: n + 1, followThrough: n + 2, bodyShape: n + 3, timing: n + 4 });

export const sequence = (over: Partial<StoredSequenceResult> = {}): StoredSequenceResult => ({
  skills: [
    { techniqueId: "inside_foot_curl", startTime: "0:01.0", endTime: "0:02.5", score: 74, quality: "clean", keyObservation: "Wrapped the foot round the ball", improvement: "Open the hips earlier", phaseScores: phases(40) },
    { techniqueId: "shoulder_drop", startTime: "0:03.0", endTime: "0:04.5", score: 52, quality: "rough", keyObservation: "Drop was too small", improvement: "Sell the fake with the shoulder", phaseScores: phases(30) },
    { techniqueId: "driven_curl", startTime: "0:05.0", endTime: "0:06.5", score: 66, quality: "decent", keyObservation: "Good contact through the ball", improvement: "Land on the striking foot", phaseScores: phases(35) },
  ],
  transitions: [
    { fromSkill: 1, toSkill: 2, quality: "smooth", score: 71, observation: "Quick reset after the curl" },
    { fromSkill: 2, toSkill: 3, quality: "hesitant", score: 55, observation: "Paused before the strike" },
  ],
  overallScore: 64,
  sequenceRating: "competent",
  flowAnalysis: "The chain holds together until the last link.",
  strengths: ["Clean first touch"],
  improvements: ["Keep the tempo up"],
  coachSummary: "A solid run of three moves.",
  confidenceScore: 82,
  confidenceReason: "Whole body in frame",
  ...over,
});

export const sequenceOk = (over: Partial<StoredSequenceResult> = {}): AnalysisOutcome<StoredSequenceResult> => ({
  status: "ok",
  result: sequence(over),
});

export const sequenceRefilm = (): AnalysisOutcome<StoredSequenceResult> => ({
  status: "refilm",
  reason: "The ball left the frame.",
  filmingTips: ["Film side-on at waist height, 3–5 m away.", "Film in good light."],
  result: sequence({ confidenceScore: 40 }),
});

/** Open-play shot from 18 yd (16.5 m) with a 0.6 s flight: measured 62 mph · 99 km/h. */
export const shot = (over: Partial<StoredShotResult> = {}): StoredShotResult => ({
  ballVisible: true,
  contactTime: "0:02.1",
  arrivalTime: "0:02.7",
  zone: "TR",
  zoneEvidence: "net_movement",
  shotType: "set_up",
  power: 8,
  trajectory: "curling_left",
  curl: "moderate",
  technique: {
    approach: "Angled run-up of four steps",
    plantFoot: "Plant foot beside the ball",
    contact: "Struck with the instep",
    followThrough: "Landed on the kicking foot",
    bodyShape: "Leaned slightly over the ball",
  },
  shotQuality: 74,
  summary: "A well-struck shot into the top corner.",
  tips: ["Lock the ankle", "Strike through the middle of the ball"],
  toNextLevel: "Add more dip by striking higher on the ball.",
  confidenceScore: 81,
  confidenceReason: "Goal and ball in frame throughout",
  mode: "openplay",
  distanceM: 16.5,
  slowMoFactor: null,
  ...over,
});

export const shotOk = (over: Partial<StoredShotResult> = {}): AnalysisOutcome<StoredShotResult> => ({
  status: "ok",
  result: shot(over),
});

export const shotRefilm = (): AnalysisOutcome<StoredShotResult> => ({
  status: "refilm",
  reason: "The ball couldn't be followed to the goal. Film again with the whole goal in frame.",
  filmingTips: ["Film from behind the shooter, slightly to one side, with the whole goal in frame."],
  result: shot({ ballVisible: false }),
});
