// Browser only: samples frames from a clip and runs the landmarker on each.
import type { Landmark } from "./math";
import type { Landmarker } from "./landmarker";

const WIDTH = 480;
const SEEK_TIMEOUT_MS = 2500;
const META_TIMEOUT_MS = 6000;

export type SampledFrames = { frames: (Landmark[] | null)[]; times: number[] };

function loadVideo(video: HTMLVideoElement): Promise<void> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("metadata timeout")), META_TIMEOUT_MS);
    video.onloadedmetadata = () => { clearTimeout(t); res(); };
    video.onerror = () => { clearTimeout(t); rej(new Error("video load failed")); };
  });
}

// iOS Safari's seeked event is unreliable, so every seek also has a timeout fallback.
function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((res) => {
    const to = setTimeout(res, SEEK_TIMEOUT_MS);
    video.onseeked = () => { clearTimeout(to); res(); };
    video.currentTime = t;
  });
}

export async function sampleFrames(file: Blob, landmarker: Landmarker, numFrames = 12): Promise<SampledFrames> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    video.src = url;
    await loadVideo(video);
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    if (dur <= 0) return { frames: [], times: [] };

    const H = Math.round(WIDTH * (video.videoHeight / Math.max(1, video.videoWidth))) || 360;
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { frames: [], times: [] };

    const times = Array.from({ length: numFrames }, (_, i) => dur * (0.05 + (0.9 * i) / (numFrames - 1)));
    const frames: (Landmark[] | null)[] = [];
    for (const t of times) {
      await seek(video, t);
      try {
        ctx.drawImage(video, 0, 0, WIDTH, H);
        const lms = landmarker.detect(canvas).landmarks?.[0];
        // Scale normalized coords to pixel space so angles are not skewed.
        frames.push(lms ? lms.map((l) => ({ x: l.x * WIDTH, y: l.y * H, visibility: l.visibility })) : null);
      } catch {
        frames.push(null);
      }
    }
    video.src = "";
    return { frames, times };
  } finally {
    URL.revokeObjectURL(url);
  }
}
