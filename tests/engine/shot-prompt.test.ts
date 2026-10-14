import { describe, expect, it } from "vitest";
import { SHOT_MODE } from "@/lib/engine/modes";
import { slowMoCheck } from "@/lib/engine/prechecks";
import { buildPrompt, type PromptCtx } from "@/lib/engine/prompts/single";
import { SEQUENCE_TECHNIQUE } from "@/lib/engine/sequence/result";
import { SHOT_SECTIONS } from "@/lib/engine/shot/prompt";
import { ShotResultSchema } from "@/lib/engine/shot/result";
import { MISSES, ZONES, type ShotMode } from "@/lib/shot/ids";

const ctx = (over: Partial<PromptCtx> = {}): PromptCtx => ({
  technique: SEQUENCE_TECHNIQUE,
  level: "intermediate",
  slowMoFactor: null,
  measurements: null,
  videoProcessing: "fixedFps",
  shot: { mode: "openplay", distanceM: null },
  ...over,
});

const prompt = (over: Partial<PromptCtx> = {}) => buildPrompt(SHOT_SECTIONS, ctx(over));
const forMode = (mode: ShotMode, distanceM: number | null = null) => prompt({ shot: { mode, distanceM } });

const MODE_HEADINGS = {
  openplay: "SHOT MODE: OPEN PLAY",
  penalty: "SHOT MODE: PENALTY",
  freekick: "SHOT MODE: FREE KICK",
} as const;

describe("SHOT_SECTIONS", () => {
  it("names every schema field, nested field and enum value", () => {
    const p = prompt();
    for (const key of Object.keys(ShotResultSchema.shape)) expect(p).toContain(key);
    for (const key of [
      "approach", "plantFoot", "contact", "followThrough", "bodyShape",
      "style", "composure", "note", "wallClearance", "dip",
    ]) {
      expect(p).toContain(key);
    }
    for (const z of [...ZONES, ...MISSES]) expect(p).toContain(`"${z}"`);
    for (const v of [
      "net_movement", "ball_in_net", "flight_path", "missed",
      "first_time", "volley", "set_up", "after_dribble", "free_kick",
      "flat", "dipping", "rising", "curling_left", "curling_right", "knuckle",
      "slight", "moderate", "heavy",
      "placed", "powered", "panenka", "driven_low", "stutter",
      "cleared", "hit_wall", "no_wall", "significant",
    ]) {
      expect(p).toContain(`"${v}"`);
    }
    expect(p).toContain("m:ss.s");
  });

  it("is an empty-goal shooting coach prompt", () => {
    expect(prompt()).toMatch(/expert shooting coach watching one shot at an empty goal/);
  });

  it("explains the timing marks", () => {
    const p = prompt();
    expect(p).toContain("contactTime is the frame the foot meets the ball");
    expect(p).toContain("arrivalTime is the frame the ball crosses the goal line or passes the goal");
    expect(p).toContain("as precise as the video allows");
  });

  it("orders zone evidence net first and covers misses and an untraceable ball", () => {
    const p = prompt();
    const net = p.indexOf("(1) net movement");
    const inNet = p.indexOf("(2) the ball in the net");
    const path = p.indexOf("(3) the flight path");
    expect(net).toBeGreaterThan(-1);
    expect(inNet).toBeGreaterThan(net);
    expect(path).toBeGreaterThan(inNet);
    expect(p).toMatch(/as seen on screen/);
    expect(p).toContain("ballVisible: false");
  });

  it("has a 1–10 power scale with anchors and shotQuality bands", () => {
    const p = prompt();
    expect(p).toMatch(/POWER \(1-10\)/);
    expect(p).toMatch(/1 = /);
    expect(p).toMatch(/10 = /);
    expect(p).toMatch(/SHOT QUALITY BANDS/);
    expect(p).toMatch(/85\+ = /);
  });

  it("shows the distance block only when a distance is given", () => {
    expect(forMode("openplay", 16.5)).toContain(
      "The player says the shot was taken from about 16.5 m. Do not estimate the distance.",
    );
    expect(forMode("penalty", 11)).toContain("about 11 m.");
    expect(forMode("openplay")).not.toContain("The player says the shot was taken from");
    expect(prompt({ shot: undefined })).not.toContain("The player says the shot was taken from");
  });

  it("shows each mode block only for its mode", () => {
    for (const mode of Object.keys(MODE_HEADINGS) as ShotMode[]) {
      const p = forMode(mode);
      for (const [other, heading] of Object.entries(MODE_HEADINGS)) {
        if (other === mode) expect(p).toContain(heading);
        else expect(p).not.toContain(heading);
      }
    }
    expect(forMode("penalty")).toMatch(/run-up/);
    expect(forMode("penalty")).toMatch(/stutter step/);
    expect(forMode("freekick")).toMatch(/wall/);
    expect(forMode("openplay")).toMatch(/telegraphed/);
    expect(prompt({ shot: undefined })).not.toContain("SHOT MODE:");
  });

  it("never mentions keepers or probabilities", () => {
    for (const p of [forMode("openplay", 20), forMode("penalty", 11), forMode("freekick", 22)]) {
      expect(p).not.toMatch(/keeper/i);
      expect(p).not.toMatch(/probabilit/i);
      expect(p).not.toMatch(/save/i);
    }
  });

  it("includes the confidence rubric, level expectation and slow-mo note only when slow", () => {
    expect(prompt()).toContain("Do NOT default to high confidence");
    expect(prompt({ level: "elite" })).toContain("Absolute scoring");
    expect(prompt()).not.toContain("SLOW MOTION");
    expect(prompt({ slowMoFactor: 4 })).toContain("approximately 4x slow motion");
  });

  it("never contains undefined or null", () => {
    const all = [
      prompt(),
      prompt({ shot: undefined }),
      forMode("penalty", 11),
      forMode("freekick", 22.9),
      prompt({ slowMoFactor: 2 }),
    ];
    for (const p of all) {
      expect(p).not.toContain("undefined");
      expect(p).not.toContain("null");
    }
  });
});

describe("SHOT_MODE", () => {
  it("is the shot mode with the slow-mo precheck only, no technique, pros or measurements", () => {
    expect(SHOT_MODE.id).toBe("shot");
    expect(SHOT_MODE.prechecks).toEqual([slowMoCheck]);
    expect(SHOT_MODE.sections).toBe(SHOT_SECTIONS);
    expect(SHOT_MODE.schema).toBe(ShotResultSchema);
    expect(SHOT_MODE.usesPros).toBe(false);
    expect(SHOT_MODE.usesMeasurements).toBe(false);
    expect(SHOT_MODE.needsTechnique).toBe(false);
  });
});
