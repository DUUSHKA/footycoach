import { describe, expect, it, vi } from "vitest";
import { ENGINE_CONFIG, withOverrides } from "@/lib/engine/config/models";
import { slowMoCheck } from "@/lib/engine/prechecks";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { SEQUENCE_TECHNIQUE } from "@/lib/engine/sequence/result";
import { ShotResultSchema, type StoredShotResult } from "@/lib/engine/shot/result";
import { runAnalysis } from "@/lib/engine/run";
import { SHOT_ID } from "@/lib/shot/ids";
import { shotFilmingTips } from "@/lib/shot/tips";
import { input, measurements, ok, setup, shotResult } from "./run-fixtures";

const shot = (o: AnalysisOutcome<unknown>) => o as AnalysisOutcome<StoredShotResult>;
const shotInput = (over: Parameters<typeof input>[0] = {}) =>
  input({ mode: "shot", techniqueId: SHOT_ID, shot: { mode: "penalty", distanceM: 11 }, ...over });
const slowMo4 = ok({ isSlowMo: true, estimatedFactor: 4, confidence: 90, reason: "" });

describe("runAnalysis in shot mode", () => {
  it("runs only the slow-mo pre-check, then one main call with the shot schema", async () => {
    const { deps, calls, mainCall, getPros } = setup({ main: ok(shotResult()) });
    const out = await runAnalysis(shotInput(), deps);
    expect(getPros).not.toHaveBeenCalled();
    const pre = calls.filter((c) => c.model === ENGINE_CONFIG.precheck.id);
    expect(pre.map((c) => c.schema)).toEqual([slowMoCheck.schema]);
    expect(calls.filter((c) => c.model === ENGINE_CONFIG.main.id)).toHaveLength(1);
    expect(mainCall()?.schema).toBe(ShotResultSchema);
    expect(out.calls).toBe(2);
    expect(shot(out.outcome).status).toBe("ok");
  });

  it("puts the mode and distance blocks into the main prompt", async () => {
    const { deps, mainCall } = setup({ main: ok(shotResult()) });
    await runAnalysis(shotInput(), deps);
    const prompt = mainCall()?.prompt ?? "";
    expect(prompt).toContain("SHOT MODE: PENALTY");
    expect(prompt).toContain("DISTANCE: The player says the shot was taken from about 11 m.");
  });

  it("leaves the distance block out when no distance was given", async () => {
    const { deps, mainCall } = setup({ main: ok(shotResult()) });
    await runAnalysis(shotInput({ shot: { mode: "freekick", distanceM: null } }), deps);
    const prompt = mainCall()?.prompt ?? "";
    expect(prompt).toContain("SHOT MODE: FREE KICK");
    expect(prompt).not.toContain("DISTANCE:");
  });

  it("stores the chosen mode, the distance and the pre-check's slow-motion factor", async () => {
    const { deps } = setup({ main: ok(shotResult()), slowMo: slowMo4 });
    const out = await runAnalysis(shotInput(), deps);
    expect(out.signals.slowMoFactor).toBe(4);
    const o = shot(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.mode).toBe("penalty");
    expect(o.result.distanceM).toBe(11);
    expect(o.result.slowMoFactor).toBe(4);
  });

  it("adds the mode's own filming tip to a refilm", async () => {
    const { deps } = setup({ main: ok(shotResult({ ballVisible: false })) });
    const o = shot((await runAnalysis(shotInput(), deps)).outcome);
    if (o.status !== "refilm") throw new Error("expected refilm");
    expect(o.filmingTips).toEqual(shotFilmingTips("penalty"));
    expect(o.result?.mode).toBe("penalty");
  });

  it("samples at least 10 fps on the main call (a 20 s clip would otherwise get 4)", async () => {
    const { deps, mainCall } = setup({ main: ok(shotResult()) });
    const out = await runAnalysis(shotInput({ durationSec: 20 }), deps);
    expect(mainCall()?.fps).toBe(10);
    expect(out.signals.fps).toBe(10);
  });

  it("keeps the 10 fps floor in slow motion and on clips too long for a default fps", async () => {
    const slow = setup({ main: ok(shotResult()), slowMo: slowMo4 });
    await runAnalysis(shotInput({ durationSec: 12 }), slow.deps);
    expect(slow.mainCall()?.fps).toBe(10);
    const long = setup({ main: ok(shotResult()) });
    await runAnalysis(shotInput({ durationSec: 50 }), long.deps);
    expect(long.mainCall()?.fps).toBe(10);
  });

  it("sends no fps in agentic mode", async () => {
    const { deps, mainCall } = setup({ main: ok(shotResult()) }, { config: withOverrides({ videoProcessing: "agentic" }) });
    await runAnalysis(shotInput({ durationSec: 20 }), deps);
    expect(mainCall()?.fps).toBeNull();
  });

  it("returns an error, with no model calls, when the shot choice is missing", async () => {
    const { deps, calls } = setup({ main: ok(shotResult()) });
    const out = await runAnalysis(shotInput({ shot: undefined }), deps);
    expect(out.outcome.status).toBe("error");
    expect(calls).toHaveLength(0);
  });

  it("never looks up the shot id, and shows the model no sequence placeholder or catalogue", async () => {
    const { deps, calls, getTechnique } = setup({ main: ok(shotResult()) });
    const listTechniques = vi.spyOn(deps.content, "listTechniques");
    await runAnalysis(shotInput(), deps);
    expect(getTechnique).not.toHaveBeenCalled();
    expect(listTechniques).not.toHaveBeenCalled();
    for (const c of calls) {
      expect(c.prompt).not.toContain(SEQUENCE_TECHNIQUE.name);
      expect(c.prompt).not.toContain("SEQUENCE");
    }
  });

  it("ignores measurements: not in the prompt, not on the result", async () => {
    const { deps, calls } = setup({ main: ok(shotResult()) });
    const out = await runAnalysis(shotInput({ measurements }), deps);
    for (const c of calls) expect(c.prompt).not.toContain("Measured body mechanics");
    const o = shot(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result).not.toHaveProperty("measurements");
    expect(o.result).not.toHaveProperty("proScores");
  });

  it("ignores a shot choice sent with another mode", async () => {
    const { deps, mainCall } = setup();
    const out = await runAnalysis(input({ shot: { mode: "penalty", distanceM: 11 } }), deps);
    expect(mainCall()?.prompt).not.toContain("SHOT MODE");
    expect(out.outcome.status).toBe("ok");
    if (out.outcome.status === "ok") expect(out.outcome.result).not.toHaveProperty("distanceM");
  });

  it("maps a main-call failure to the same error outcome as single mode", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = { ok: false as const, kind: "schema" as const, message: "RAW" };
    const s = setup({ main: fail });
    const one = setup({ main: fail });
    const shotOut = await runAnalysis(shotInput(), s.deps);
    const singleOut = await runAnalysis(input(), one.deps);
    expect(shotOut.outcome).toEqual(singleOut.outcome);
    expect(shotOut.outcome.status).toBe("error");
  });
});
