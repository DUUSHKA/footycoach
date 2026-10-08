import { describe, expect, it } from "vitest";
import { fpsForClip } from "@/lib/engine/config/fps";
import { LEVELS, levelConfig } from "@/lib/engine/config/levels";
import { ENGINE_CONFIG, withOverrides } from "@/lib/engine/config/models";

describe("fpsForClip", () => {
  it.each([
    [5, null, 10],
    [5.1, null, 6],
    [10, null, 6],
    [20, null, 4],
    [40, null, 2],
    [41, null, null],
    [null, null, null],
    [8, 4, 3],
    [30, 8, 2],
    [8, 2, 6],
  ])("fpsForClip(%s, %s) = %s", (d, slow, expected) => {
    expect(fpsForClip(d, slow)).toBe(expected);
  });
});

describe("levelConfig", () => {
  it("has the semi_pro threshold", () => {
    expect(levelConfig("semi_pro").wrongTechniqueThreshold).toBe(82);
  });
  it("falls back to intermediate", () => {
    expect(levelConfig("nope")).toEqual(LEVELS.intermediate);
  });
  it("has all numbers and wording per level", () => {
    expect(LEVELS.beginner).toMatchObject({ boost: 15, wrongTechniqueThreshold: 50, phaseFloor: 40 });
    expect(LEVELS.elite).toMatchObject({ boost: 0, wrongTechniqueThreshold: 92, phaseFloor: 0 });
    for (const l of Object.values(LEVELS)) {
      expect(l.expectation.length).toBeGreaterThan(0);
      expect(l.anchor.length).toBeGreaterThan(0);
    }
  });
});

describe("ENGINE_CONFIG", () => {
  it("has initial values", () => {
    expect(ENGINE_CONFIG.main.id).toBe("gemini-3.8-flash");
    expect(ENGINE_CONFIG.precheck.id).toBe("gemini-3.5-flash-lite");
    expect(ENGINE_CONFIG.videoProcessing).toBe("fixedFps");
    expect(ENGINE_CONFIG.main.reviewBy).toBe("2027-01-08");
  });
  it("withOverrides does not mutate", () => {
    const o = withOverrides({ videoProcessing: "agentic", mainModel: "x" });
    expect(o.videoProcessing).toBe("agentic");
    expect(o.main.id).toBe("x");
    expect(ENGINE_CONFIG.videoProcessing).toBe("fixedFps");
    expect(ENGINE_CONFIG.main.id).toBe("gemini-3.8-flash");
  });
});
