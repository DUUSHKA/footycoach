import { describe, expect, it } from "vitest";
import { SEQUENCE_MODE } from "@/lib/engine/modes";
import { slowMoCheck } from "@/lib/engine/prechecks";
import { buildPrompt, type PromptCtx } from "@/lib/engine/prompts/single";
import { SEQUENCE_SECTIONS } from "@/lib/engine/sequence/prompt";
import { SEQUENCE_TECHNIQUE, SequenceResultSchema } from "@/lib/engine/sequence/result";

const catalogue = [
  { id: "power_shot", name: "Power shot", category: "shooting" },
  { id: "step_over", name: "Step over", category: "dribbling" },
  { id: "inside_pass", name: "Inside pass", category: "passing" },
];

const ctx = (over: Partial<PromptCtx> = {}): PromptCtx => ({
  technique: SEQUENCE_TECHNIQUE,
  level: "intermediate",
  slowMoFactor: null,
  measurements: null,
  videoProcessing: "fixedFps",
  sequence: { catalogue, hints: [] },
  ...over,
});

const prompt = (over: Partial<PromptCtx> = {}) => buildPrompt(SEQUENCE_SECTIONS, ctx(over));

describe("SEQUENCE_SECTIONS", () => {
  it("names every schema field", () => {
    const p = prompt();
    for (const key of Object.keys(SequenceResultSchema.shape)) expect(p).toContain(key);
    for (const key of [
      "techniqueId", "startTime", "endTime", "score", "quality", "keyObservation", "improvement",
      "phaseScores", "approach", "execution", "followThrough", "bodyShape", "timing",
      "fromSkill", "toSkill", "observation",
    ]) {
      expect(p).toContain(key);
    }
    expect(p).toContain("m:ss.s");
  });

  it("lists every catalogue id as an id: name (category) line", () => {
    const p = prompt();
    for (const t of catalogue) expect(p).toContain(`${t.id}: ${t.name} (${t.category})`);
    expect(p).toMatch(/closest match/i);
  });

  it("lists hints in order with the guide-only rule", () => {
    const p = prompt({ sequence: { catalogue, hints: ["step_over", "power_shot", "step_over"] } });
    expect(p).toContain("1. Step over (step_over)\n2. Power shot (power_shot)\n3. Step over (step_over)");
    expect(p).toContain(
      "use them as the main guide, include techniques that are not listed, and never score a listed technique you cannot see",
    );
  });

  it("has no hints block without hints", () => {
    const p = prompt();
    expect(p).not.toMatch(/HINTS/);
    expect(p).not.toContain("never score a listed technique");
  });

  it("includes the confidence rubric, level expectation and slow-mo note only when slow", () => {
    expect(prompt()).toContain("Do NOT default to high confidence");
    expect(prompt({ level: "elite" })).toContain("Absolute scoring");
    expect(prompt()).not.toContain("SLOW MOTION");
    expect(prompt({ slowMoFactor: 4 })).toContain("approximately 4x slow motion");
  });

  it("says 2–6 techniques work best", () => {
    expect(prompt()).toContain("2–6");
  });

  it("omits the catalogue and hints sections without ctx.sequence", () => {
    const p = prompt({ sequence: undefined });
    expect(p).not.toContain("power_shot");
    expect(p).not.toContain("undefined");
  });

  it("never contains undefined or null", () => {
    const withAll = prompt({ slowMoFactor: 2, sequence: { catalogue, hints: ["power_shot"] } });
    for (const p of [prompt(), withAll]) {
      expect(p).not.toContain("undefined");
      expect(p).not.toContain("null");
    }
  });
});

describe("SEQUENCE_MODE", () => {
  it("is the sequence mode with the slow-mo precheck only and no technique", () => {
    expect(SEQUENCE_MODE.id).toBe("sequence");
    expect(SEQUENCE_MODE.prechecks).toEqual([slowMoCheck]);
    expect(SEQUENCE_MODE.sections).toBe(SEQUENCE_SECTIONS);
    expect(SEQUENCE_MODE.schema).toBe(SequenceResultSchema);
    expect(SEQUENCE_MODE.usesPros).toBe(false);
    expect(SEQUENCE_MODE.usesMeasurements).toBe(false);
    expect(SEQUENCE_MODE.needsTechnique).toBe(false);
  });
});
