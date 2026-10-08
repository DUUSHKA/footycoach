import fs from "node:fs";
import { configLabel, parseArgs } from "./args";
import { CLIPS_DIR, errorRow, evalClip, loadManifests, skippedRow } from "./clip";
import { summarize, writeReport, type ClipRow, type ConfigRun } from "./report";
import { ensureUpload, readCache } from "./uploads";

async function main(): Promise<void> {
  if (fs.existsSync(".env.local")) process.loadEnvFile?.(".env.local");
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not set. Add it to .env.local or the environment.");
  }
  const { clips, bad } = loadManifests(args.only);
  for (const b of bad) console.error(`${b.name}: ${b.message} (skipped)`);
  if (!clips.length) {
    throw new Error(
      `No usable clip manifests found in ${CLIPS_DIR}${args.only ? ` for --only ${args.only.join(",")}` : ""}. See eval/README.md.`,
    );
  }
  const cache = readCache();
  const uploads = new Map<string, { fileUri: string; mimeType: string } | { error: string }>();
  for (const { manifest, video } of clips) {
    if (manifest.case === "consistency") continue; // skipped before any upload
    if (!fs.existsSync(video)) {
      uploads.set(manifest.name, { error: `${video} not found` });
      continue;
    }
    console.log(`Uploading ${manifest.name} (cached when fresh)...`);
    uploads.set(manifest.name, await ensureUpload(manifest.name, video, cache));
  }

  const results: ConfigRun[] = [];
  for (const [i, config] of args.configs.entries()) {
    const label = configLabel(config, args.compare ? i : undefined);
    console.log(`\nConfig ${label}`);
    const rows: ClipRow[] = bad.map((b) => errorRow(b.name, `bad manifest: ${b.message}`));
    for (const { manifest } of clips) {
      const upload = uploads.get(manifest.name) ?? { error: "no upload" };
      const row =
        manifest.case === "consistency" ? skippedRow(manifest) : await evalClip(manifest, upload, config, args.runs);
      console.log(`  ${manifest.name}: ${row.skipped ? "skipped" : row.pass ? "pass" : "FAIL"}`);
      rows.push(row);
    }
    const run: ConfigRun = { label, config, runsPerClip: args.runs, clips: rows };
    const s = summarize(run);
    console.log(`  ${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped`);
    results.push(run);
  }
  const { jsonPath, mdPath } = writeReport(results);
  console.log(`\nReport: ${mdPath}\n        ${jsonPath}`);
}

main().catch((e: unknown) => {
  console.error(`eval: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
