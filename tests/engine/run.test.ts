import { describe, expect, it, vi } from "vitest";
import type { Player, Pro, Technique } from "@/content/schema";
import { ENGINE_CONFIG, withOverrides } from "@/lib/engine/config/models";
import type { GenerateArgs, GenerateResult } from "@/lib/engine/gemini";
import { proScoresCheck, slowMoCheck, wrongTechniqueCheck } from "@/lib/engine/prechecks";
import type { SingleResult } from "@/lib/engine/result";
import { runAnalysis, type AnalyzeInput, type RunDeps } from "@/lib/engine/run";
import type { Measurements } from "@/lib/measure/types";

const technique: Technique = {
  id: "power_shot",
  name: "Power shot",
  emoji: "x",
  category: "shooting",
  difficulty: "Intermediate",
  phases: ["Run-up", "Plant foot"],
  checklist: ["Plant foot beside ball?", "Locked ankle?", "Head over ball?"],
  filmingTips: ["Side-on"],
};
const pro = (id: string, playerId: string): Pro => ({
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
const players: Player[] = [
  { id: "ronaldo", name: "Cristiano Ronaldo", short: "CR7", gender: "m" },
  { id: "messi", name: "Lionel Messi", short: "Messi", gender: "m" },
];
const twoPros = [pro("ronaldo_power", "ronaldo"), pro("messi_curl", "messi")];

const mainResult = (over: Partial<SingleResult> = {}): SingleResult => ({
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

const measurements: Measurements = {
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
const ok = (value: unknown, u = usage): GenerateResult<unknown> => ({ ok: true, value, usage: u });

const defaults: Required<Canned> = {
  slowMo: ok({ isSlowMo: false, estimatedFactor: 1, confidence: 90, reason: "" }),
  wrongTechnique: ok({ isCorrectTechnique: true, detectedTechnique: "Power shot", confidence: 90, reason: "" }),
  proScores: ok({ scores: { ronaldo_power: 80, messi_curl: 40 }, matchedProId: "messi_curl", reasoning: "" }),
  main: ok(mainResult()),
};

function setup(canned: Canned = {}, opts: { pros?: Pro[]; config?: RunDeps["config"] } = {}) {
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
  const deps: RunDeps = {
    generate,
    config: opts.config ?? ENGINE_CONFIG,
    content: {
      getTechnique: (id: string) => (id === technique.id ? technique : undefined),
      getPros,
      getPlayer: (id: string) => players.find((p) => p.id === id),
    },
  };
  const mainCall = () => calls.find((c) => c.model === deps.config.main.id);
  return { deps, calls, mainCall, getPros };
}

const input = (over: Partial<AnalyzeInput> = {}): AnalyzeInput => ({
  mode: "single",
  techniqueId: "power_shot",
  fileUri: "files/abc",
  mimeType: "video/mp4",
  durationSec: 12,
  measurements: null,
  ...over,
});

describe("runAnalysis", () => {
  it("runs pre-checks on the precheck model without fps, then the main call", async () => {
    const { deps, calls, mainCall } = setup();
    const out = await runAnalysis(input(), deps);
    expect(out.outcome.status).toBe("ok");
    expect(out.calls).toBe(4);
    const pre = calls.filter((c) => c.model === ENGINE_CONFIG.precheck.id);
    expect(pre).toHaveLength(3);
    for (const c of pre) {
      expect(c.fps).toBeNull();
      expect(c.videoProcessing).toBe("fixedFps");
    }
    expect(mainCall()?.fps).toBe(4);
  });

  it("returns wrongTechnique when the pre-check and the main analysis both say so", async () => {
    const { deps, mainCall } = setup({
      wrongTechnique: ok({ isCorrectTechnique: false, detectedTechnique: "Dribbling", confidence: 70, reason: "dribbling seen" }),
      main: ok(mainResult({ wrongTechniqueDetected: true, wrongTechniqueReason: "no strike" })),
    });
    const out = await runAnalysis(input(), deps);
    expect(out.outcome).toEqual({
      status: "wrongTechnique",
      detected: "Dribbling",
      reason: "dribbling seen",
      confidence: 70,
    });
    expect(mainCall()).toBeDefined();
    expect(out.calls).toBe(4);
  });

  it("drops spaceAwareness for non-dribbling techniques and keeps it for dribbling", async () => {
    const spaceAwareness = { headPosition: "down" as const, score: 70, observation: "o", tip: "t" };
    const shot = setup({ main: ok(mainResult({ spaceAwareness })) });
    const out = await runAnalysis(input(), shot.deps);
    expect(out.outcome.status === "ok" && out.outcome.result.spaceAwareness).toBeFalsy();

    const dribble = setup({ main: ok(mainResult({ spaceAwareness })) });
    dribble.deps.content.getTechnique = () => ({ ...technique, category: "dribbling" });
    const out2 = await runAnalysis(input(), dribble.deps);
    expect(out2.outcome.status === "ok" && out2.outcome.result.spaceAwareness).toEqual(spaceAwareness);
  });

  it("ignores a pre-check wrong-technique flag the main analysis overrules", async () => {
    const { deps } = setup({
      wrongTechnique: ok({ isCorrectTechnique: false, detectedTechnique: "Trivela", confidence: 80, reason: "outside foot" }),
    });
    const out = await runAnalysis(input(), deps);
    expect(out.outcome.status).toBe("ok");
    expect(out.diagnostics.some((d) => d.startsWith("wrongTechnique: overruled") && d.includes("Trivela"))).toBe(true);
  });

  it("still returns ok when a pre-check fails, logging and returning each failure as a diagnostic", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps, mainCall } = setup({
      slowMo: { ok: false, kind: "http", message: "boom" },
      wrongTechnique: { ok: false, kind: "schema", message: "bad" },
    });
    const out = await runAnalysis(input(), deps);
    expect(out.outcome.status).toBe("ok");
    expect(mainCall()).toBeDefined();
    expect(out.signals.slowMoFactor).toBeNull();
    expect(out.diagnostics).toEqual(["slowMo: http boom", "wrongTechnique: schema bad"]);
    const logged = err.mock.calls.map((c) => c.join(" "));
    expect(logged.some((l) => l.includes("slowMo") && l.includes("http") && l.includes("boom"))).toBe(true);
    expect(logged.some((l) => l.includes("wrongTechnique") && l.includes("schema") && l.includes("bad"))).toBe(true);
    err.mockRestore();
  });

  it("returns no diagnostics when every call succeeds", async () => {
    const { deps } = setup();
    expect((await runAnalysis(input(), deps)).diagnostics).toEqual([]);
  });

  it("uses fps 3 on a 12 s clip in 4x slow motion and reports signals", async () => {
    const { deps, mainCall } = setup({
      slowMo: ok({ isSlowMo: true, estimatedFactor: 4, confidence: 80, reason: "" }),
    });
    const out = await runAnalysis(input({ durationSec: 12 }), deps);
    expect(mainCall()?.fps).toBe(3);
    expect(out.signals).toEqual({ slowMoFactor: 4, fps: 3 });
  });

  it("sends no fps on the main call in agentic mode", async () => {
    const { deps, mainCall } = setup({}, { config: withOverrides({ videoProcessing: "agentic" }) });
    const out = await runAnalysis(input(), deps);
    expect(mainCall()?.fps).toBeNull();
    expect(mainCall()?.videoProcessing).toBe("agentic");
    expect(out.signals.fps).toBeNull();
  });

  it("maps a main schema failure to a readable error without model text", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = setup({
      main: { ok: false, kind: "schema", message: "Gemini response failed validation: overallScore SECRET_MODEL_TEXT" },
    });
    const out = await runAnalysis(input(), deps);
    expect(out.outcome.status).toBe("error");
    if (out.outcome.status !== "error") throw new Error("unreachable");
    expect(out.outcome.message).toBe("The analysis came back incomplete. Try again.");
    expect(out.outcome.message).not.toContain("SECRET_MODEL_TEXT");
    expect(out.diagnostics).toEqual(["schema Gemini response failed validation: overallScore SECRET_MODEL_TEXT"]);
    err.mockRestore();
  });

  it("maps timeout and http failures to readable errors", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = setup({ main: { ok: false, kind: "timeout", message: "timed out" } });
    expect((await runAnalysis(input(), t.deps)).outcome).toEqual({
      status: "error",
      message: "The analysis took too long. Try again.",
    });
    const h = setup({ main: { ok: false, kind: "http", message: "500" } });
    expect((await runAnalysis(input(), h.deps)).outcome).toEqual({
      status: "error",
      message: "The analysis service had a problem. Try again.",
    });
    err.mockRestore();
  });

  it("returns refilm when main confidence is 40", async () => {
    const { deps } = setup({ main: ok(mainResult({ confidenceScore: 40 })) });
    const out = await runAnalysis(input(), deps);
    expect(out.outcome.status).toBe("refilm");
  });

  it("attaches pro scores, matched pro and measurements to a refilm result too", async () => {
    const { deps } = setup({ main: ok(mainResult({ confidenceScore: 40 })) });
    const out = await runAnalysis(input({ measurements }), deps);
    if (out.outcome.status !== "refilm") throw new Error("expected refilm");
    expect(out.outcome.result.proScores).toEqual({ ronaldo_power: 80, messi_curl: 40 });
    expect(out.outcome.result.matchedProId).toBe("messi_curl");
    expect(out.outcome.result.measurements).toEqual(measurements);
  });

  it("sums usage over all calls", async () => {
    const { deps } = setup({
      slowMo: ok({ isSlowMo: false, estimatedFactor: 1, confidence: 90, reason: "" }, { inputTokens: 1, outputTokens: 2 }),
      main: ok(mainResult(), { inputTokens: 1000, outputTokens: 500 }),
    });
    const out = await runAnalysis(input(), deps);
    expect(out.usage).toEqual({ inputTokens: 1 + 100 + 100 + 1000, outputTokens: 2 + 10 + 10 + 500 });
  });

  it("returns an error for an unknown technique without any call", async () => {
    const { deps, calls } = setup();
    const out = await runAnalysis(input({ techniqueId: "nope" }), deps);
    expect(out.outcome).toEqual({ status: "error", message: "Unknown technique." });
    expect(calls).toHaveLength(0);
    expect(out.calls).toBe(0);
  });

  it("skips pro scoring with one pro", async () => {
    const { deps, calls } = setup({}, { pros: [twoPros[0]] });
    const out = await runAnalysis(input(), deps);
    expect(calls.some((c) => c.schema === proScoresCheck.schema)).toBe(false);
    expect(out.calls).toBe(3);
    if (out.outcome.status !== "ok") throw new Error("expected ok");
    expect(out.outcome.result.proScores).toBeUndefined();
  });

  it("passes previous into the prompt and attaches pro scores, matched pro and measurements", async () => {
    const { deps, mainCall, getPros } = setup();
    const out = await runAnalysis(
      input({ measurements, previous: { score: 57, createdAt: "2026-10-01", count: 3 } }),
      deps,
    );
    expect(getPros).toHaveBeenCalledWith("power_shot", "all");
    expect(mainCall()?.prompt).toContain("Last score was 57/100");
    expect(mainCall()?.prompt).toContain("Lionel Messi");
    if (out.outcome.status !== "ok") throw new Error("expected ok");
    expect(out.outcome.result.proScores).toEqual({ ronaldo_power: 80, messi_curl: 40 });
    expect(out.outcome.result.matchedProId).toBe("messi_curl");
    expect(out.outcome.result.measurements).toEqual(measurements);
    // intermediate boost of 8 applied
    expect(out.outcome.result.overallScore).toBe(68);
  });

  it("uses the profile level and pro gender", async () => {
    const { deps, getPros } = setup();
    const out = await runAnalysis(
      input({
        profile: {
          id: "p", userId: "local", schemaVersion: 1, name: "K", foot: "right",
          level: "beginner", units: "metric", proGender: "female",
        },
      }),
      deps,
    );
    expect(getPros).toHaveBeenCalledWith("power_shot", "female");
    if (out.outcome.status !== "ok") throw new Error("expected ok");
    expect(out.outcome.result.overallScore).toBe(75);
  });
});
