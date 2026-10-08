import { describe, expect, it, vi } from "vitest";
import { measureClip } from "@/lib/measure/measureClip";
import { pose } from "./fixtures";

const blob = new Blob(["x"]);
const frames = [pose(), pose(), pose({ 27: { x: 150 } }), pose(), pose()];
const times = [0, 1, 2, 3, 4];

describe("measureClip", () => {
  it("returns measurements from injected deps", async () => {
    const m = await measureClip(blob, {}, {
      loadLandmarker: async () => ({ detect: () => ({}) }),
      sampleFrames: async () => ({ frames, times }),
    });
    expect(m?.framesTracked).toBe(5);
    expect(m?.actionTimeSec).toBe(2);
  });
  it("returns null when the landmarker throws", async () => {
    const m = await measureClip(blob, {}, {
      loadLandmarker: async () => { throw new Error("boom"); },
      sampleFrames: async () => ({ frames, times }),
    });
    expect(m).toBeNull();
  });
  it("returns null after timeoutMs when the landmarker never resolves", async () => {
    vi.useFakeTimers();
    const p = measureClip(blob, { timeoutMs: 500 }, {
      loadLandmarker: () => new Promise(() => {}),
      sampleFrames: async () => ({ frames, times }),
    });
    await vi.advanceTimersByTimeAsync(501);
    await expect(p).resolves.toBeNull();
    vi.useRealTimers();
  });
});
