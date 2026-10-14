// Spike only (not app code): the shot clips under eval/clips/shot-*, read without the app's schema.
import fs from "node:fs";
import path from "node:path";

export const CLIPS_DIR = "eval/clips";
export const OUT_DIR = "scripts/spike/ball-track/out";

export interface ShotClip {
  name: string;
  /** clip.mp4 or clip.mov, null when the video is missing. */
  video: string | null;
  /** Hand-marked times in seconds from manifest.expected, when given. */
  contactTime?: number;
  arrivalTime?: number;
}

export function listShotClips(only?: string[]): ShotClip[] {
  if (!fs.existsSync(CLIPS_DIR)) return [];
  return fs
    .readdirSync(CLIPS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith("shot-") && (!only || only.includes(d.name)))
    .map((d) => {
      const dir = path.join(CLIPS_DIR, d.name);
      const video = ["clip.mp4", "clip.mov"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f)) ?? null;
      const file = path.join(dir, "manifest.json");
      const expected = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")).expected ?? {}) : {};
      return { name: d.name, video, contactTime: expected.contactTime, arrivalTime: expected.arrivalTime };
    });
}

/** `--only a,b` from argv, else undefined. */
export function onlyArg(argv: string[]): string[] | undefined {
  const i = argv.indexOf("--only");
  return i >= 0 && argv[i + 1] ? argv[i + 1].split(",") : undefined;
}
