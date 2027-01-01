import { describe, expect, it, vi } from "vitest";
import { ENGINE_CONFIG, withOverrides } from "@/lib/engine/config/models";
import { ConsistencyResultSchema, type StoredConsistencyResult } from "@/lib/engine/consistency/result";
import { proScoresCheck, slowMoCheck, wrongTechniqueCheck } from "@/lib/engine/prechecks";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { runAnalysis } from "@/lib/engine/run";
import { consistencyResult, input, mainResult, measurements, ok, setup, single, technique, twoPros } from "./run-fixtures";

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
    const o = single(out.outcome);
    expect(o.status === "ok" && o.result.spaceAwareness).toBeFalsy();

    const dribble = setup({ main: ok(mainResult({ spaceAwareness })) });
    dribble.deps.content.getTechnique = () => ({ ...technique, category: "dribbling" });
    const out2 = await runAnalysis(input(), dribble.deps);
    const o2 = single(out2.outcome);
    expect(o2.status === "ok" && o2.result.spaceAwareness).toEqual(spaceAwareness);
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

  it("has no fps floor in single mode: a 20 s clip gets 4", async () => {
    const { deps, mainCall } = setup();
    await runAnalysis(input({ durationSec: 20 }), deps);
    expect(mainCall()?.fps).toBe(4);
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
    const o = single(out.outcome);
    if (o.status !== "refilm") throw new Error("expected refilm");
    expect(o.result.proScores).toEqual({ ronaldo_power: 80, messi_curl: 40 });
    expect(o.result.matchedProId).toBe("messi_curl");
    expect(o.result.measurements).toEqual(measurements);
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
    const o = single(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.proScores).toBeUndefined();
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
    const o = single(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.proScores).toEqual({ ronaldo_power: 80, messi_curl: 40 });
    expect(o.result.matchedProId).toBe("messi_curl");
    expect(o.result.measurements).toEqual(measurements);
    // intermediate boost of 8 applied
    expect(o.result.overallScore).toBe(68);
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
    const o = single(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.overallScore).toBe(75);
  });
});

describe("runAnalysis in consistency mode", () => {
  const consistency = (o: AnalysisOutcome<unknown>) => o as AnalysisOutcome<StoredConsistencyResult>;
  const wrongFlag = ok({ isCorrectTechnique: false, detectedTechnique: "Dribbling", confidence: 70, reason: "dribbling seen" });

  it("runs only the slow-mo and wrong-technique pre-checks, then one main call with the consistency schema", async () => {
    const { deps, calls, mainCall } = setup({ main: ok(consistencyResult()) });
    const out = await runAnalysis(input({ mode: "consistency" }), deps);
    const pre = calls.filter((c) => c.model === ENGINE_CONFIG.precheck.id);
    expect(pre.map((c) => c.schema)).toEqual([slowMoCheck.schema, wrongTechniqueCheck.schema]);
    expect(calls.some((c) => c.schema === proScoresCheck.schema)).toBe(false);
    expect(calls.filter((c) => c.model === ENGINE_CONFIG.main.id)).toHaveLength(1);
    expect(mainCall()?.schema).toBe(ConsistencyResultSchema);
    expect(mainCall()?.prompt).toContain("CONSISTENCY");
    // A 12 s clip would get 4 fps; plant to contact needs at least 10 per real second.
    expect(mainCall()?.fps).toBe(10);
    expect(out.calls).toBe(3);
    const o = consistency(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    // intermediate boost of 8 on the rep mean of 65
    expect(o.result.sessionScore).toBe(73);
  });

  it("applies the slow-motion factor to the fps", async () => {
    const { deps, mainCall } = setup({
      slowMo: ok({ isSlowMo: true, estimatedFactor: 4, confidence: 80, reason: "" }),
      main: ok(consistencyResult()),
    });
    const out = await runAnalysis(input({ mode: "consistency" }), deps);
    expect(mainCall()?.fps).toBe(3);
    expect(out.signals).toEqual({ slowMoFactor: 4, fps: 3 });
  });

  it("counts slow motion towards the frame floor, and applies it when the length is unknown", async () => {
    const twice = setup({
      slowMo: ok({ isSlowMo: true, estimatedFactor: 2, confidence: 80, reason: "" }),
      main: ok(consistencyResult()),
    });
    await runAnalysis(input({ mode: "consistency" }), twice.deps);
    expect(twice.mainCall()?.fps).toBe(5);
    const unknown = setup({ main: ok(consistencyResult()) });
    await runAnalysis(input({ mode: "consistency", durationSec: null }), unknown.deps);
    expect(unknown.mainCall()?.fps).toBe(10);
  });

  it("uses pro cues as good form only: no pro name or measurements in the prompt, nothing on the result", async () => {
    const { deps, calls, mainCall } = setup({ main: ok(consistencyResult()) });
    const out = await runAnalysis(input({ mode: "consistency", measurements }), deps);
    for (const c of calls) expect(c.prompt).not.toContain("Measured body mechanics");
    expect(mainCall()?.prompt).toContain("GOOD FORM CUES");
    expect(mainCall()?.prompt).not.toContain("Lionel Messi");
    const o = consistency(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result).not.toHaveProperty("measurements");
    expect(o.result).not.toHaveProperty("proScores");
    expect(o.result).not.toHaveProperty("matchedProId");
  });

  it("returns wrongTechnique with the pre-check details only when the main analysis agrees", async () => {
    const agree = setup({
      wrongTechnique: wrongFlag,
      main: ok(consistencyResult({ wrongTechniqueDetected: true, wrongTechniqueReason: "no strike" })),
    });
    expect((await runAnalysis(input({ mode: "consistency" }), agree.deps)).outcome).toEqual({
      status: "wrongTechnique",
      detected: "Dribbling",
      reason: "dribbling seen",
      confidence: 70,
    });

    const overrule = setup({ wrongTechnique: wrongFlag, main: ok(consistencyResult()) });
    const out = await runAnalysis(input({ mode: "consistency" }), overrule.deps);
    expect(out.outcome.status).toBe("ok");
    expect(out.diagnostics.some((d) => d.startsWith("wrongTechnique: overruled") && d.includes("Dribbling"))).toBe(true);
  });
});
