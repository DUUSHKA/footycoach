/** Shared fakes for the runAnalysis tests (single, consistency, sequence and shot). */
import { vi } from "vitest";
import type { Player, Pro, Technique } from "@/content/schema";
import type { ConsistencyResult } from "@/lib/engine/consistency/result";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import type { GenerateArgs, GenerateResult } from "@/lib/engine/gemini";
import { proScoresCheck, slowMoCheck, wrongTechniqueCheck } from "@/lib/engine/prechecks";
import type { AnalysisOutcome, SingleResult, StoredResult } from "@/lib/engine/result";
import type { SequenceResult } from "@/lib/engine/sequence/result";
import type { ShotResult } from "@/lib/engine/shot/result";
import type { AnalyzeInput, RunDeps } from "@/lib/engine/run";
import type { Measurements } from "@/lib/measure/types";

export const technique: Technique = {
  id: "power_shot",
  name: "Power shot",
  emoji: "x",
  category: "shooting",
  difficulty: "Intermediate",
  phases: ["Run-up", "Plant foot"],
  checklist: ["Plant foot beside ball?", "Locked ankle?", "Head over ball?"],
  filmingTips: ["Side-on"],
};
export const pro = (id: string, playerId: string): Pro => ({
  id,
  playerId,
  techniqueId: "power_shot",
  emoji: "x",
  style: `${id} style`,
  color: "#aabbcc",
  description: "d",
  cues: ["c1", "c2", "c3", "c4", "c5", "c6"],
  mechanics: { bodyLean: "a", hipRotation: "b", armPosition: "c", headPosition: "d" },
});
export const players: Player[] = [
  { id: "ronaldo", name: "Cristiano Ronaldo", short: "CR7", gender: "m" },
  { id: "messi", name: "Lionel Messi", short: "Messi", gender: "m" },
];
export const catalogue: Technique[] = [
  technique,
  { ...technique, id: "elastico", name: "Elastico", category: "dribbling" },
];
export const twoPros = [pro("ronaldo_power", "ronaldo"), pro("messi_curl", "messi")];

export const mainResult = (over: Partial<SingleResult> = {}): SingleResult => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  insufficientEvidence: false,
  checklistItemsVisible: 3,
  confidenceScore: 80,
  confidenceReason: "clear view",
  overallScore: 60,
  phaseScores: { "Run-up": 20, "Plant foot": 60 },
  contactAt: "0:02",
  timingAnalysis: { observation: "", score: 50, tip: "" },
  ballContact: { zone: "", surface: "", quality: "clean", score: 50, feedback: "" },
  summary: "",
  strengths: [],
  proSimilarities: [],
  improvements: [],
  bodyMechanics: { bodyLean: "", hipRotation: "", armPosition: "", headPosition: "" },
  keyDeltas: [],
  replayCues: [],
  whatWouldMake90: "",
  focusDrill: { name: "", description: "", reps: "" },
  personalizedTip: "",
  nextStep: "",
  ...over,
});

export const measurements: Measurements = {
  actionTimeSec: 1.4,
  torsoLeanSetup: 5,
  torsoLeanAction: 12,
  torsoLeanFollow: 8,
  leftKneeAction: 150,
  rightKneeAction: 160,
  twistAction: 20,
  armSpreadAction: 1.3,
  headTiltAction: 10,
  framesTracked: 40,
  framesTotal: 45,
};

type Canned = Partial<Record<"slowMo" | "wrongTechnique" | "proScores" | "main", GenerateResult<unknown>>>;
const usage = { inputTokens: 100, outputTokens: 10 };
export const ok = (value: unknown, u = usage): GenerateResult<unknown> => ({ ok: true, value, usage: u });

const defaults: Required<Canned> = {
  slowMo: ok({ isSlowMo: false, estimatedFactor: 1, confidence: 90, reason: "" }),
  wrongTechnique: ok({ isCorrectTechnique: true, detectedTechnique: "Power shot", confidence: 90, reason: "" }),
  proScores: ok({ scores: { ronaldo_power: 80, messi_curl: 40 }, matchedProId: "messi_curl", reasoning: "" }),
  main: ok(mainResult()),
};

export function setup(canned: Canned = {}, opts: { pros?: Pro[]; config?: RunDeps["config"] } = {}) {
  const responses = { ...defaults, ...canned };
  const calls: GenerateArgs<unknown>[] = [];
  const generate = vi.fn(async (args: GenerateArgs<unknown>) => {
    calls.push(args);
    if (args.schema === slowMoCheck.schema) return responses.slowMo;
    if (args.schema === wrongTechniqueCheck.schema) return responses.wrongTechnique;
    if (args.schema === proScoresCheck.schema) return responses.proScores;
    return responses.main;
  }) as unknown as RunDeps["generate"];
  const getPros = vi.fn(() => ({ pros: opts.pros ?? twoPros, fallback: false }));
  const getTechnique = vi.fn((id: string) => (id === technique.id ? technique : undefined));
  const deps: RunDeps = {
    generate,
    config: opts.config ?? ENGINE_CONFIG,
    content: {
      getTechnique,
      getPros,
      getPlayer: (id: string) => players.find((p) => p.id === id),
      listTechniques: () => catalogue,
    },
  };
  const mainCall = () => calls.find((c) => c.model === deps.config.main.id);
  return { deps, calls, mainCall, getPros, getTechnique };
}

export const input = (over: Partial<AnalyzeInput> = {}): AnalyzeInput => ({
  mode: "single",
  techniqueId: "power_shot",
  fileUri: "files/abc",
  mimeType: "video/mp4",
  durationSec: 12,
  measurements: null,
  ...over,
});

export const consistencyResult = (over: Partial<ConsistencyResult> = {}): ConsistencyResult => ({
  wrongTechniqueDetected: false,
  wrongTechniqueReason: "",
  confidenceScore: 80,
  confidenceReason: "clear view",
  repsDetected: 2,
  reps: [
    { repNumber: 1, startTime: "0:01.0", endTime: "0:02.0", score: 60, quality: "decent", keyObservation: "a" },
    { repNumber: 2, startTime: "0:03.0", endTime: "0:04.0", score: 70, quality: "clean", keyObservation: "b" },
  ],
  consistencyScore: 70,
  consistencyRating: "fairly consistent",
  bestRep: 2,
  worstRep: 1,
  whatVaries: [],
  whatStaysSolid: [],
  varianceAnalysis: "",
  coachVerdict: "",
  topFix: { phase: "", issue: "", fix: "" },
  focusDrill: { name: "", description: "", reps: "" },
  nextStep: "",
  ...over,
});

/** Narrow a runAnalysis outcome to single-rep; the tests calling it ran mode "single". */
export const single = (o: AnalysisOutcome<unknown>): AnalysisOutcome<StoredResult> => o as AnalysisOutcome<StoredResult>;

export const sequenceResult = (over: Partial<SequenceResult> = {}): SequenceResult => ({
  skills: [
    {
      techniqueId: "power_shot",
      startTime: "0:01.0",
      endTime: "0:02.0",
      score: 70,
      quality: "decent",
      keyObservation: "a",
      improvement: "b",
      phaseScores: { approach: 70, execution: 70, followThrough: 70, bodyShape: 70, timing: 70 },
    },
  ],
  transitions: [],
  overallScore: 68,
  sequenceRating: "competent",
  flowAnalysis: "",
  strengths: [],
  improvements: [],
  coachSummary: "",
  confidenceScore: 80,
  confidenceReason: "clear view",
  ...over,
});

export const shotResult = (over: Partial<ShotResult> = {}): ShotResult => ({
  ballVisible: true,
  contactTime: "0:02.1",
  arrivalTime: "0:02.5",
  zone: "TR",
  zoneEvidence: "net_movement",
  shotType: "penalty",
  power: 8,
  trajectory: "flat",
  curl: "none",
  technique: { approach: "a", plantFoot: "p", contact: "c", followThrough: "f", bodyShape: "b" },
  shotQuality: 74,
  summary: "s",
  tips: ["t"],
  toNextLevel: "n",
  confidenceScore: 80,
  confidenceReason: "clear view",
  ...over,
});
