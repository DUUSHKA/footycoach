import { describe, expect, it } from "vitest";
import {
  DrillSchema,
  PlayerSchema,
  ProSchema,
  TechniqueSchema,
} from "@/content/schema";

const mechanics = {
  bodyLean: "Slight lean back",
  hipRotation: "Open hips",
  armPosition: "Arms wide",
  headPosition: "Eyes on ball",
};

const validPro = {
  id: "messi_curl",
  playerId: "lionel-messi",
  techniqueId: "curl",
  emoji: "⚽",
  style: "Finesse",
  color: "#1a2b3c",
  description: "Classic curler.",
  cues: ["a", "b", "c", "d", "e", "f"],
  mechanics,
};

const validTechnique = {
  id: "curl",
  name: "Curl",
  emoji: "⚽",
  alias: "Finesse shot",
  category: "shooting",
  difficulty: "Intermediate",
  phases: ["Approach"],
  checklist: ["Plant foot beside ball"],
  filmingTips: ["Film from behind"],
};

const validDrill = {
  id: "cone-curl",
  legacyKey: "shooting:0",
  name: "Cone curl",
  sets: "3",
  reps: "10",
  cones: "4",
  desc: "Curl around cones.",
  difficulty: "Beginner",
  techniqueIds: ["curl"],
};

describe("ProSchema", () => {
  it("accepts a valid pro", () => {
    expect(ProSchema.safeParse(validPro).success).toBe(true);
  });
  it("rejects 5 cues", () => {
    expect(ProSchema.safeParse({ ...validPro, cues: ["a", "b", "c", "d", "e"] }).success).toBe(false);
  });
  it("rejects colour 'green'", () => {
    expect(ProSchema.safeParse({ ...validPro, color: "green" }).success).toBe(false);
  });
  it("rejects a missing mechanics field", () => {
    const { bodyLean: _omit, ...rest } = mechanics;
    expect(ProSchema.safeParse({ ...validPro, mechanics: rest }).success).toBe(false);
  });
});

describe("TechniqueSchema", () => {
  it("accepts a valid technique", () => {
    expect(TechniqueSchema.safeParse(validTechnique).success).toBe(true);
  });
  it("rejects empty phases", () => {
    expect(TechniqueSchema.safeParse({ ...validTechnique, phases: [] }).success).toBe(false);
  });
});

describe("PlayerSchema", () => {
  it("rejects id 'Lionel Messi'", () => {
    expect(
      PlayerSchema.safeParse({ id: "Lionel Messi", name: "Lionel Messi", short: "Messi", gender: "m" }).success,
    ).toBe(false);
  });
});

describe("DrillSchema", () => {
  it("accepts a valid drill", () => {
    expect(DrillSchema.safeParse(validDrill).success).toBe(true);
  });
  it("rejects a missing legacyKey", () => {
    const { legacyKey: _omit, ...rest } = validDrill;
    expect(DrillSchema.safeParse(rest).success).toBe(false);
  });
});
