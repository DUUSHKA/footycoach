import { describe, expect, it } from "vitest";
import { getPlayer, getPros } from "@/content";
import type { Technique } from "@/content/schema";
import { ConsistencyResultSchema } from "@/lib/engine/consistency/result";
import { CONSISTENCY_SECTIONS } from "@/lib/engine/consistency/prompt";
import { CONSISTENCY_MODE } from "@/lib/engine/modes";
import { slowMoCheck, wrongTechniqueCheck } from "@/lib/engine/prechecks";
import { buildPrompt, type PromptCtx } from "@/lib/engine/prompts/single";

const technique: Technique = {
  id: "power_shot",
  name: "Power shot",
  emoji: "x",
  category: "shooting",
  difficulty: "Intermediate",
  phases: ["Run-up", "Plant foot", "Lace contact"],
  checklist: ["Plant foot beside ball?"],
  filmingTips: ["Side-on"],
};

const ctx = (over: Partial<PromptCtx> = {}): PromptCtx => ({
  technique,
  level: "intermediate",
  slowMoFactor: null,
  measurements: null,
  videoProcessing: "fixedFps",
  ...over,
});

const prompt = (over: Partial<PromptCtx> = {}) => buildPrompt(CONSISTENCY_SECTIONS, ctx(over));

describe("CONSISTENCY_SECTIONS", () => {
  it("names every schema field", () => {
    const p = prompt();
    for (const key of Object.keys(ConsistencyResultSchema.shape)) expect(p).toContain(key);
    for (const key of ["repNumber", "startTime", "endTime", "quality", "keyObservation"]) {
      expect(p).toContain(key);
    }
  });

  it("uses m:ss.s times", () => {
    expect(prompt()).toContain("0:02.4");
  });

  it("judges all reps on one standard and does not inflate", () => {
    const p = prompt();
    expect(p).toMatch(/same standard/i);
    expect(p).toMatch(/do not inflate/i);
  });

  it("asks for every detected rep to be scored on the same standard and included", () => {
    expect(prompt()).toContain("Score every rep you detect on the same standard and include every complete rep");
  });

  it("includes the four consistency bands and the confidence rubric", () => {
    const p = prompt();
    expect(p).toContain("85+");
    expect(p).toContain("65-84");
    expect(p).toContain("45-64");
    expect(p).toContain("below 45");
    expect(p).toContain("Do NOT default to high confidence");
  });

  it("includes the level expectation and the four-step job", () => {
    const p = prompt({ level: "elite" });
    expect(p).toContain("Absolute scoring");
    expect(p).toMatch(/ceiling/i);
    expect(p).toMatch(/repeatability/i);
  });

  it("gives the technique's checklist and phases to judge against", () => {
    const p = prompt();
    expect(p).toContain("1. Plant foot beside ball?");
    expect(p).toContain("Run-up, Plant foot, Lace contact");
  });

  it("gives pro cues as a picture of good form, without naming a pro to compare with", () => {
    const pro = { ...getPros("inside_foot_curl", "all").pros[0], cues: ["Open the hips early"] };
    const p = prompt({ pro, proPlayer: getPlayer(pro.playerId) });
    expect(p).toContain("Open the hips early");
    expect(p).not.toContain(getPlayer(pro.playerId)!.name);
    expect(prompt()).not.toContain("GOOD FORM CUES");
  });

  it("asks for one specific fix, tied to what was visible in the best and weakest reps", () => {
    const p = prompt();
    expect(p).toMatch(/topFix[^\n]*phase[^\n]*issue[^\n]*fix/);
    expect(p).toMatch(/best rep[^\n]*weakest rep/i);
    expect(p).toMatch(/only what you can see/i);
  });

  it("lets reps be the same instead of pushing for a made-up difference", () => {
    const p = prompt();
    expect(p).toMatch(/do not invent a difference/i);
    expect(p).toMatch(/identical reps are a valid finding/i);
  });

  it("keeps ball flight and filming advice to what this video supports", () => {
    const p = prompt();
    expect(p).toMatch(/do not say the ball went high, low or wide/i);
    expect(p).toMatch(/camera angle only if this video/i);
  });

  it("only names a left or right foot when the profile gives it", () => {
    expect(prompt()).toMatch(/"plant foot" and "kicking foot"/);
  });

  it("adds the slow-mo note only when slow motion", () => {
    expect(prompt()).not.toContain("SLOW MOTION");
    expect(prompt({ slowMoFactor: 4 })).toContain("approximately 4x slow motion");
  });

  it("phrases previous as the last consistency session, only when present", () => {
    expect(prompt()).not.toMatch(/last consistency session/i);
    const p = prompt({ previous: { score: 71, createdAt: "2026-10-01", nextStep: "Slow down", count: 3 } });
    expect(p).toMatch(/last consistency session/i);
    expect(p).toContain("71");
    expect(p).toContain("Slow down");
  });

  it("never contains undefined or null", () => {
    const withAll = prompt({ previous: { score: 1, createdAt: "d", count: 1 }, slowMoFactor: 2 });
    for (const p of [prompt(), withAll]) {
      expect(p).not.toContain("undefined");
      expect(p).not.toContain("null");
    }
  });
});

describe("CONSISTENCY_MODE", () => {
  it("is the consistency mode with slow-mo and wrong-technique prechecks only", () => {
    expect(CONSISTENCY_MODE.id).toBe("consistency");
    expect(CONSISTENCY_MODE.prechecks).toEqual([slowMoCheck, wrongTechniqueCheck]);
    expect(CONSISTENCY_MODE.sections).toBe(CONSISTENCY_SECTIONS);
    expect(CONSISTENCY_MODE.schema).toBe(ConsistencyResultSchema);
  });
});
