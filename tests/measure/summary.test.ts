import { describe, expect, it } from "vitest";
import { actionFrameIndex, summarize } from "@/lib/measure/pose/summary";
import { pose } from "./fixtures";

const moved = (dx: number) => pose({ 27: { x: 85 + dx }, 28: { x: 115 + dx } });

describe("actionFrameIndex", () => {
  it("picks the frame with the largest displacement vs the previous frame", () => {
    expect(actionFrameIndex([pose(), moved(5), moved(40), moved(42)])).toBe(2);
  });
  it("ignores untracked neighbours", () => {
    expect(actionFrameIndex([pose(), null, moved(100), moved(101)])).toBe(3);
  });
  it("returns null when no consecutive tracked pair exists", () => {
    expect(actionFrameIndex([pose(), null, pose(), null])).toBeNull();
  });
});

describe("summarize", () => {
  it("returns null with fewer than 4 tracked frames", () => {
    const f = [pose(), pose(), pose(), null, null];
    expect(summarize(f, [0, 1, 2, 3, 4])).toBeNull();
  });
  it("produces rounded measurements from synthetic frames", () => {
    const frames = [pose(), pose(), moved(60), pose(), pose()];
    const times = [0.12, 0.34, 0.56, 0.78, 1];
    const m = summarize(frames, times);
    expect(m).toEqual({
      actionTimeSec: 0.6,
      torsoLeanSetup: 0,
      torsoLeanAction: 0,
      torsoLeanFollow: 0,
      leftKneeAction: 135,
      rightKneeAction: 135,
      twistAction: 0,
      armSpreadAction: 1.3,
      headTiltAction: 0,
      framesTracked: 5,
      framesTotal: 5,
    });
  });
  it("uses null for follow-through when no tracked frame follows the action", () => {
    const m = summarize([pose(), pose(), pose(), pose(), moved(60)], [0, 1, 2, 3, 4]);
    expect(m!.torsoLeanFollow).toBeNull();
    expect(m!.torsoLeanSetup).toBe(0);
  });
});
