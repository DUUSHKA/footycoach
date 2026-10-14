import { describe, expect, it, vi } from "vitest";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import { slowMoCheck } from "@/lib/engine/prechecks";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { SequenceResultSchema, type StoredSequenceResult } from "@/lib/engine/sequence/result";
import { runAnalysis } from "@/lib/engine/run";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { input, measurements, ok, sequenceResult, setup } from "./run-fixtures";

const sequence = (o: AnalysisOutcome<unknown>) => o as AnalysisOutcome<StoredSequenceResult>;
const seqInput = (over: Parameters<typeof input>[0] = {}) => input({ mode: "sequence", techniqueId: SEQUENCE_ID, ...over });

describe("runAnalysis in sequence mode", () => {
  it("runs only the slow-mo pre-check, then one main call with the sequence schema", async () => {
    const { deps, calls, mainCall, getPros } = setup({ main: ok(sequenceResult()) });
    const out = await runAnalysis(seqInput(), deps);
    expect(getPros).not.toHaveBeenCalled();
    const pre = calls.filter((c) => c.model === ENGINE_CONFIG.precheck.id);
    expect(pre.map((c) => c.schema)).toEqual([slowMoCheck.schema]);
    expect(calls.filter((c) => c.model === ENGINE_CONFIG.main.id)).toHaveLength(1);
    expect(mainCall()?.schema).toBe(SequenceResultSchema);
    expect(mainCall()?.prompt).toContain("SEQUENCE");
    expect(out.calls).toBe(2);
    const o = sequence(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.overallScore).toBe(68);
  });

  it("puts the catalogue and the hints into the main prompt", async () => {
    const { deps, mainCall } = setup({ main: ok(sequenceResult()) });
    await runAnalysis(seqInput({ hints: ["elastico", "power_shot"] }), deps);
    const prompt = mainCall()?.prompt ?? "";
    expect(prompt).toContain("power_shot: Power shot (shooting)");
    expect(prompt).toContain("elastico: Elastico (dribbling)");
    expect(prompt).toContain("1. Elastico (elastico)\n2. Power shot (power_shot)");
  });

  it("ignores measurements: not in the prompt, not on the result", async () => {
    const { deps, calls } = setup({ main: ok(sequenceResult()) });
    const out = await runAnalysis(seqInput({ measurements }), deps);
    for (const c of calls) expect(c.prompt).not.toContain("Measured body mechanics");
    const o = sequence(out.outcome);
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result).not.toHaveProperty("measurements");
    expect(o.result).not.toHaveProperty("proScores");
  });

  it("never looks up the sequence id as a technique", async () => {
    const { deps, getTechnique } = setup({ main: ok(sequenceResult()) });
    const out = await runAnalysis(seqInput(), deps);
    expect(out.outcome.status).toBe("ok");
    expect(getTechnique).not.toHaveBeenCalledWith(SEQUENCE_ID);
  });

  it("maps a main-call failure to the same error outcome as single mode", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = { ok: false as const, kind: "schema" as const, message: "RAW" };
    const seq = setup({ main: fail });
    const one = setup({ main: fail });
    const seqOut = await runAnalysis(seqInput(), seq.deps);
    const singleOut = await runAnalysis(input(), one.deps);
    expect(seqOut.outcome).toEqual(singleOut.outcome);
    expect(seqOut.outcome.status).toBe("error");
  });
});
