import type { StoredResult } from "@/lib/engine/result";
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";

export const profile = {
  id: "profile",
  userId: "local" as const,
  schemaVersion: 1 as const,
  name: "Sam",
  foot: "right" as const,
  level: "intermediate" as const,
  position: "Winger",
  units: "metric" as const,
  proGender: "all" as const,
};

export const single: StoredResult = {
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  insufficientEvidence: false,
  checklistItemsVisible: 5,
  confidenceScore: 80,
  confidenceReason: "Clear side view",
  overallScore: 73,
  phaseScores: { "Approach": 80, "Contact": 61 },
  contactAt: "0:02.4",
  timingAnalysis: { observation: "Slightly early", score: 70, tip: "Wait a beat" },
  ballContact: { zone: "lower half", surface: "inside foot", quality: "glancing", score: 64, feedback: "Catch more ball" },
  summary: "A decent curl with a rushed contact.",
  strengths: ["Good run-up angle"],
  proSimilarities: ["Low follow-through like the pro"],
  improvements: [{ phase: "Contact", issue: "Foot opens too early", fix: "Keep ankle locked", proComparison: "Pro holds", timestamp: "0:02.4" }],
  bodyMechanics: { bodyLean: "Leans back", hipRotation: "Good", armPosition: "Wide", headPosition: "Up" },
  keyDeltas: ["Lean is 12 degrees more than the pro"],
  replayCues: [{ timestamp: "0:01.8", label: "Plant", observation: "Plant foot too far", tip: "Plant closer" }],
  whatWouldMake90: "Lock the ankle through contact",
  focusDrill: { name: "Wall curls", description: "Curl against a wall", reps: "3x10" },
  personalizedTip: "Film from the side",
  nextStep: "Repeat the wall drill",
  matchedProId: "messi_curl",
  proScores: { messi_curl: 71 },
  measurements: {
    actionTimeSec: 2.4, torsoLeanSetup: 5, torsoLeanAction: 18, torsoLeanFollow: 9,
    leftKneeAction: 150, rightKneeAction: 120, twistAction: 22, armSpreadAction: 1.4, headTiltAction: 10,
    framesTracked: 90, framesTotal: 100,
  },
};

export const consistency: StoredConsistencyResult = {
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  confidenceScore: 85,
  confidenceReason: "Clear",
  repsDetected: 2,
  reps: [
    { repNumber: 1, startTime: "0:01.0", endTime: "0:03.0", score: 82, quality: "clean", keyObservation: "Tidy plant" },
    { repNumber: 2, startTime: "0:05.0", endTime: "0:07.0", score: 55, quality: "rough", keyObservation: "Leaned back" },
  ],
  consistencyScore: 68,
  consistencyRating: "inconsistent",
  bestRep: 1,
  worstRep: 2,
  whatVaries: ["Lean"],
  whatStaysSolid: ["Run-up"],
  varianceAnalysis: "Fatigue shows by rep two.",
  coachVerdict: "Good base, shaky finish.",
  focusDrill: { name: "Rhythm reps", description: "Five in a row", reps: "5x5" },
  nextStep: "Slow down",
  sessionScore: 70,
};
