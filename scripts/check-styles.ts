import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { findStyleViolations, type StyleFile } from "./check-styles/find";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIRS = ["components", "app"];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith(".tsx") || entry.name.endsWith(".module.css")) out.push(full);
  }
  return out;
}

const files: StyleFile[] = DIRS.flatMap((d) => walk(path.join(ROOT, d)))
  .map((full) => path.relative(ROOT, full).split(path.sep).join("/"))
  .filter((rel) => rel !== "styles/tokens.css")
  .map((rel) => ({ path: rel, text: readFileSync(path.join(ROOT, rel), "utf8") }));

const violations = findStyleViolations(files);
for (const v of violations) console.error(`${v.path}:${v.line} ${v.rule}`);
if (violations.length > 0) {
  console.error(`check-styles: ${violations.length} violation(s)`);
  process.exit(1);
}
console.log(`check-styles: ${files.length} files OK`);
