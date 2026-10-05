import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ClipManifestSchema } from "@/eval/manifest.schema";

const clipsDir = path.resolve(__dirname, "../../eval/clips");

const folders = fs.existsSync(clipsDir)
  ? fs
      .readdirSync(clipsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(clipsDir, d.name, "manifest.json")))
      .map((d) => d.name)
  : [];

describe("eval clips", () => {
  it("finds the eval/clips folder", () => {
    expect(fs.existsSync(clipsDir)).toBe(true);
  });

  it.each(folders)("%s has a valid manifest named after its folder", (folder) => {
    const raw = JSON.parse(fs.readFileSync(path.join(clipsDir, folder, "manifest.json"), "utf8"));
    const manifest = ClipManifestSchema.parse(raw);
    expect(manifest.name).toBe(folder);
  });
});
