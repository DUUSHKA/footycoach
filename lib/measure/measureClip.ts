// Browser only. Never throws: any failure or timeout yields null.
import type { Measurements } from "./types";
import { loadLandmarker, type Landmarker } from "./pose/landmarker";
import { sampleFrames, type SampledFrames } from "./pose/frames";
import { summarize } from "./pose/summary";

export type MeasureDeps = {
  loadLandmarker: () => Promise<Landmarker>;
  sampleFrames: (file: Blob, landmarker: Landmarker, numFrames: number) => Promise<SampledFrames>;
};

export async function measureClip(
  file: Blob,
  opts: { timeoutMs?: number; numFrames?: number } = {},
  deps: MeasureDeps = { loadLandmarker, sampleFrames },
): Promise<Measurements | null> {
  const { timeoutMs = 15000, numFrames = 12 } = opts;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const run = (async () => {
      const landmarker = await deps.loadLandmarker();
      const { frames, times } = await deps.sampleFrames(file, landmarker, numFrames);
      return summarize(frames, times);
    })();
    // A late rejection after the timeout wins must not become an unhandled rejection.
    run.catch(() => {});
    const timeout = new Promise<null>((res) => {
      timer = setTimeout(() => res(null), timeoutMs);
    });
    return await Promise.race([run, timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
