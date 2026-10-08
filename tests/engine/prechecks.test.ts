import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Player, Pro, Technique } from "@/content/schema";
import {
  isWrongTechnique,
  pickPro,
  proScoresCheck,
  shouldRunProScores,
  SINGLE_PRECHECKS,
  slowMoCheck,
  slowMoFactorFrom,
  wrongTechniqueCheck,
  type PrecheckCtx,
} from "@/lib/engine/prechecks";

const technique: Technique = {
  id: "power_shot",
  name: "Power shot",
  emoji: "x",
  category: "shooting",
  difficulty: "Intermediate",
  phases: ["Run-up"],
  checklist: ["Plant foot beside ball?", "Locked ankle?", "Head over ball?", "Fourth item?"],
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
const pros = [pro("ronaldo_shot", "ronaldo"), pro("messi_shot", "messi")];

const ctx: PrecheckCtx = {
  technique,
  level: "semi_pro",
  slowMoFactor: null,
  measurements: null,
  videoProcessing: "fixedFps",
  pros,
  players,
};

const slow = (confidence: number, over = {}) => ({
  isSlowMo: true,
  estimatedFactor: 4 as const,
  confidence,
  reason: "r",
  ...over,
});
const wrong = (confidence: number, isCorrectTechnique = false) => ({
  isCorrectTechnique,
  detectedTechnique: "dribbling",
  confidence,
  reason: "r",
});

describe("slowMoFactorFrom", () => {
  it("needs confidence >= 60", () => {
    expect(slowMoFactorFrom(slow(59))).toBeNull();
    expect(slowMoFactorFrom(slow(60))).toBe(4);
  });
  it("is null for null, not-slow-mo", () => {
    expect(slowMoFactorFrom(null)).toBeNull();
    expect(slowMoFactorFrom(slow(90, { isSlowMo: false }))).toBeNull();
  });
  it("falls back to 2 when the factor is falsy", () => {
    expect(slowMoFactorFrom(slow(90, { estimatedFactor: 0 }))).toBe(2);
  });
});

describe("isWrongTechnique", () => {
  it("uses the level threshold", () => {
    expect(isWrongTechnique(wrong(81), "semi_pro")).toBe(false);
    expect(isWrongTechnique(wrong(82), "semi_pro")).toBe(true);
    expect(isWrongTechnique(wrong(82), "beginner")).toBe(true);
    expect(isWrongTechnique(wrong(60), "elite")).toBe(false);
  });
  it("is false when correct or null", () => {
    expect(isWrongTechnique(wrong(99, true), "semi_pro")).toBe(false);
    expect(isWrongTechnique(null, "semi_pro")).toBe(false);
  });
});

describe("pickPro", () => {
  const res = (matchedProId: string, scores: Record<string, number>) => ({
    matchedProId,
    scores,
    reasoning: "r",
  });
  it("uses a valid matchedProId", () => {
    expect(pickPro(res("messi_shot", { ronaldo_shot: 90, messi_shot: 10 }), pros)).toBe("messi_shot");
  });
  it("falls back to argmax for an unknown id", () => {
    expect(pickPro(res("nobody", { ronaldo_shot: 30, messi_shot: 70 }), pros)).toBe("messi_shot");
  });
  it("ignores scores for unknown pros and returns undefined with no data", () => {
    expect(pickPro(res("nobody", { ghost: 99, ronaldo_shot: 20 }), pros)).toBe("ronaldo_shot");
    expect(pickPro(null, pros)).toBeUndefined();
    expect(pickPro(res("nobody", {}), pros)).toBeUndefined();
  });
});

describe("prompts", () => {
  it("wrong-technique prompt has the first three checklist items only", () => {
    const p = wrongTechniqueCheck.prompt(ctx);
    expect(p).toContain("Power shot");
    expect(p).toContain("Plant foot beside ball?. Locked ankle?. Head over ball?");
    expect(p).not.toContain("Fourth item?");
    expect(p).not.toContain("Return ONLY");
  });
  it("slow-mo prompt asks about slow motion", () => {
    expect(slowMoCheck.prompt(ctx)).toContain("slow motion");
  });
  it("pro-scores prompt lists player names, style and first 3 cues", () => {
    const p = proScoresCheck.prompt(ctx);
    expect(p).toContain("ronaldo_shot: Cristiano Ronaldo — ronaldo_shot style. Key cues: c1; c2; c3");
    expect(p).toContain("messi_shot: Lionel Messi");
    expect(p).not.toContain("c4");
  });
});

describe("schemas and list", () => {
  it("slowMo factor is a literal union that maps to a JSON-schema enum", () => {
    expect(slowMoCheck.schema.safeParse(slow(80)).success).toBe(true);
    expect(slowMoCheck.schema.safeParse(slow(80, { estimatedFactor: 3 })).success).toBe(false);
    expect(slowMoCheck.schema.safeParse(slow(101)).success).toBe(false);
    expect(slowMoCheck.schema.safeParse(slow(50.5)).success).toBe(false);
    const js = JSON.stringify(z.toJSONSchema(slowMoCheck.schema));
    expect(js).toMatch(/"enum":\[1,2,4,8\]|"const":8/);
  });
  it("pro scores are int 0-100", () => {
    const ok = { scores: { a: 50 }, matchedProId: "a", reasoning: "r" };
    expect(proScoresCheck.schema.safeParse(ok).success).toBe(true);
    expect(proScoresCheck.schema.safeParse({ ...ok, scores: { a: 101 } }).success).toBe(false);
  });
  it("exports the single-rep list and the pro-scores gate", () => {
    expect(SINGLE_PRECHECKS.map((c) => c.id)).toEqual(["slowMo", "wrongTechnique", "proScores"]);
    expect(shouldRunProScores(pros)).toBe(true);
    expect(shouldRunProScores(pros.slice(0, 1))).toBe(false);
    expect(shouldRunProScores([])).toBe(false);
  });
});
