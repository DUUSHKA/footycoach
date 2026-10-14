// Spike only (not app code). Timing errors of each ball tracker against the hand-marked manifest times.
// Run: npx tsx scripts/spike/ball-track/compare.ts [--run eval/runs/<file>.json] [--only shot-a,shot-b]
// Reads: eval/clips/shot-*/manifest.json (expected.contactTime / arrivalTime, seconds),
//        out/<clip>.mediapipe.json, out/<clip>.sam3.json (from mediapipe.html / sam3-fal.ts),
//        the eval run JSON (contactSec / arrivalSec per clip row; default: the newest eval/runs/*.json).
import fs from "node:fs";
import path from "node:path";
import { OUT_DIR, listShotClips, onlyArg, type ShotClip } from "./shotClips";

type Times = { contact: number | null; arrival: number | null } | null;

function readJson(file: string): Record<string, unknown> | null {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>) : null;
}

const num = (v: unknown) => (typeof v === "number" ? v : null);

function trackerTimes(clip: string, source: "mediapipe" | "sam3"): Times {
  const j = readJson(path.join(OUT_DIR, `${clip}.${source}.json`));
  return j ? { contact: num(j.contact), arrival: num(j.arrival) } : null;
}

function newestRun(): string | null {
  const dir = "eval/runs";
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  return files.length ? path.join(dir, files[files.length - 1]) : null;
}

/** Gemini's median times per clip name, from every config in the run file (the last config wins). */
function geminiTimes(runFile: string | null): Map<string, Times> {
  const out = new Map<string, Times>();
  const j = runFile ? readJson(runFile) : null;
  for (const run of (j?.runs as { clips?: Record<string, unknown>[] }[] | undefined) ?? []) {
    for (const row of run.clips ?? []) {
      out.set(String(row.name), { contact: num(row.contactSec), arrival: num(row.arrivalSec) });
    }
  }
  return out;
}

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "-" : n.toFixed(3));
const err = (got: number | null | undefined, want: number | undefined) =>
  got === null || got === undefined || want === undefined ? null : got - want;

function main(): void {
  const argv = process.argv.slice(2);
  const runAt = argv.indexOf("--run");
  const runFile = runAt >= 0 ? argv[runAt + 1] : newestRun();
  const clips: ShotClip[] = listShotClips(onlyArg(argv));
  if (!clips.length) {
    console.log("No shot clips in eval/clips/shot-* — nothing to compare.");
    return;
  }
  const gemini = geminiTimes(runFile);
  console.log(`Eval run: ${runFile ?? "none"}`);
  console.log("| Clip | Source | Contact hand / got / error (s) | Arrival hand / got / error (s) |");
  console.log("| --- | --- | --- | --- |");
  const errors: Record<string, number[]> = {};
  for (const clip of clips) {
    const sources: [string, Times][] = [
      ["mediapipe", trackerTimes(clip.name, "mediapipe")],
      ["sam3", trackerTimes(clip.name, "sam3")],
      ["gemini", gemini.get(clip.name) ?? null],
    ];
    for (const [source, t] of sources) {
      if (!t) {
        console.log(`| ${clip.name} | ${source} | skipped (no output) | skipped (no output) |`);
        continue;
      }
      const ce = err(t.contact, clip.contactTime);
      const ae = err(t.arrival, clip.arrivalTime);
      for (const e of [ce, ae]) if (e !== null) (errors[source] ??= []).push(Math.abs(e));
      console.log(
        `| ${clip.name} | ${source} | ${fmt(clip.contactTime)} / ${fmt(t.contact)} / ${fmt(ce)} | ${fmt(clip.arrivalTime)} / ${fmt(t.arrival)} / ${fmt(ae)} |`,
      );
    }
  }
  console.log("");
  for (const [source, es] of Object.entries(errors)) {
    const mean = es.reduce((a, b) => a + b, 0) / es.length;
    console.log(`${source}: mean absolute error ${mean.toFixed(3)} s over ${es.length} times, max ${Math.max(...es).toFixed(3)} s`);
  }
}

main();
