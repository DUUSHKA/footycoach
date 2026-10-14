// Spike only (not app code). SAM 3 video tracking on fal.ai, prompt "soccer ball", for every shot clip.
// Run: npx tsx scripts/spike/ball-track/sam3-fal.ts [--only shot-a,shot-b] [--fps 30]
// Needs FAL_KEY (environment or .env.local). Sends each clip to fal.ai; costs money (see the ADR).
//
// Request shape: model inputs (video_url, prompt, apply_mask, detection_threshold) and outputs
// (video, boundingbox_frames_zip) were checked on https://fal.ai/models/fal-ai/sam-3/video/api on
// 2026-10-14. The raw REST queue calls (queue.fal.run URLs, "Authorization: Key", status/response
// URLs) follow fal's documented queue API and are UNVERIFIED (no live call has been made).
// That page documents no numeric per-frame boxes for this endpoint (only a zip of overlay images),
// so toFrames() is a best guess and the raw response is always saved next to the output.
import fs from "node:fs";
import path from "node:path";
import { proposeTimes } from "./heuristic.mjs";
import { OUT_DIR, listShotClips, onlyArg } from "./shotClips";

const MODEL = "fal-ai/sam-3/video";
const QUEUE = `https://queue.fal.run/${MODEL}`;

interface Frame {
  t: number;
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
  score: number | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(url: string, key: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Submit, poll the queue until COMPLETED, return the result. */
async function track(video: string, key: string): Promise<Record<string, unknown>> {
  const mime = video.endsWith(".mov") ? "video/quicktime" : "video/mp4";
  // fal accepts base64 data URIs for file inputs (fine for short spike clips).
  const videoUrl = `data:${mime};base64,${fs.readFileSync(video).toString("base64")}`;
  const queued = await call(QUEUE, key, { video_url: videoUrl, prompt: "soccer ball", apply_mask: true, detection_threshold: 0.2 });
  const statusUrl = String(queued.status_url ?? `${QUEUE}/requests/${queued.request_id}/status`);
  const responseUrl = String(queued.response_url ?? `${QUEUE}/requests/${queued.request_id}`);
  for (;;) {
    const s = await call(statusUrl, key);
    if (s.status === "COMPLETED") return call(responseUrl, key);
    if (s.status !== "IN_QUEUE" && s.status !== "IN_PROGRESS") throw new Error(`status ${JSON.stringify(s)}`);
    await sleep(3000);
  }
}

/**
 * Best guess: per-frame normalised [cx, cy, w, h] boxes in `boxes` with `scores` (the shape fal
 * documents for its RLE outputs), one entry per frame at `fps`. Empty when the response has none.
 */
function toFrames(result: Record<string, unknown>, fps: number): Frame[] {
  const boxes = result.boxes;
  if (!Array.isArray(boxes) || boxes.length < 2) return [];
  const scores = Array.isArray(result.scores) ? (result.scores as number[]) : [];
  return boxes.map((b, i) => {
    const t = i / fps;
    if (!Array.isArray(b) || b.length !== 4) return { t, x: null, y: null, w: null, h: null, score: null };
    const [cx, cy, w, h] = b as number[];
    return { t, x: cx - w / 2, y: cy - h / 2, w, h, score: scores[i] ?? null };
  });
}

async function main(): Promise<void> {
  if (fs.existsSync(".env.local")) process.loadEnvFile?.(".env.local");
  const key = process.env.FAL_KEY;
  if (!key) {
    console.log("FAL_KEY not set — skipped");
    return;
  }
  const argv = process.argv.slice(2);
  const fpsAt = argv.indexOf("--fps");
  const fps = fpsAt >= 0 ? Number(argv[fpsAt + 1]) : 30;
  const clips = listShotClips(onlyArg(argv));
  if (!clips.length) {
    console.log("No shot clips in eval/clips/shot-* — nothing to do.");
    return;
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const clip of clips) {
    if (!clip.video) {
      console.log(`${clip.name}: no clip.mp4 or clip.mov — skipped`);
      continue;
    }
    const started = Date.now();
    try {
      const result = await track(clip.video, key);
      fs.writeFileSync(path.join(OUT_DIR, `${clip.name}.sam3.raw.json`), JSON.stringify(result, null, 2));
      const frames = toFrames(result, fps);
      const { contact, arrival } = proposeTimes(frames);
      const out = { clip: clip.name, source: "sam3-fal", fps, contact, arrival, elapsedMs: Date.now() - started, unverifiedShape: frames.length === 0, frames };
      fs.writeFileSync(path.join(OUT_DIR, `${clip.name}.sam3.json`), JSON.stringify(out, null, 2));
      console.log(`${clip.name}: ${frames.length} frames, contact ${contact ?? "none"}, arrival ${arrival ?? "none"}${frames.length ? "" : " (no per-frame boxes in the response; see .sam3.raw.json)"}`);
    } catch (e) {
      console.log(`${clip.name}: failed — ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
