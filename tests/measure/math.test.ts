import { describe, expect, it } from "vitest";
import { angleAt, armSpread, headTilt, isTracked, torsoLean, twist } from "@/lib/measure/pose/math";
import { pose } from "./fixtures";

describe("angleAt", () => {
  it("returns 180 for a straight leg", () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 0, y: 100 })).toBe(180);
  });
  it("returns 90 for a right angle", () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 50, y: 50 })).toBe(90);
  });
  it("returns null for a degenerate vector", () => {
    expect(angleAt({ x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 10, y: 10 })).toBeNull();
  });
});

describe("pose metrics", () => {
  it("upright torso has zero lean, and head straight above shoulders has zero tilt", () => {
    const p = pose();
    expect(torsoLean(p)).toBe(0);
    expect(headTilt(p)).toBe(0);
  });
  it("leaning torso is measured from vertical", () => {
    expect(torsoLean(pose({ 11: { x: 120, y: 120 }, 12: { x: 160, y: 120 } }))).toBe(45);
  });
  it("twist is zero for aligned shoulders and hips, and grows with shoulder rotation", () => {
    expect(twist(pose())).toBe(0);
    expect(twist(pose({ 11: { y: 70 }, 12: { y: 90 } }))).toBe(27);
  });
  it("arm spread is wrist distance over shoulder width, one decimal", () => {
    // wrists at (70,120),(130,120); shoulder mid (100,80): dist 50 each; width 40
    expect(armSpread(pose())).toBe(1.3);
  });
  it("returns null, never NaN, when shoulders coincide", () => {
    const p = pose({ 11: { x: 100, y: 80 }, 12: { x: 100, y: 80 } });
    expect(armSpread(p)).toBeNull();
  });
  it("returns null torso lean for coincident hip and shoulder midpoints", () => {
    expect(torsoLean(pose({ 11: { x: 100, y: 160 }, 12: { x: 100, y: 160 } }))).toBeNull();
  });
});

describe("isTracked", () => {
  it("is false for null", () => expect(isTracked(null)).toBe(false));
  it("is false at exactly 0.5", () => expect(isTracked(pose({}, 0.5))).toBe(false));
  it("is true above 0.5", () => expect(isTracked(pose({}, 0.51))).toBe(true));
  it("is false when core landmarks are missing", () => expect(isTracked([{ x: 0, y: 0, visibility: 1 }])).toBe(false));
});
