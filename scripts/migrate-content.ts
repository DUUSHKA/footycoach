import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROS } from "../old/app/data/pros";
import {
  CATEGORY_META,
  DRILL_LIBRARY,
  FILMING_TIPS,
  PHASES,
  VISUAL_CHECKLIST,
} from "../old/app/data/categories";
import type { CategoryId } from "../content/schema";
import { migrate } from "./migrate/migrate";
import type { OldContent } from "./migrate/types";

const HEADER =
  "// Generated once by scripts/migrate-content.ts, then edited by hand. Do not regenerate.\n";

const camel = (id: string) => id.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

function file(importPath: string, type: string, name: string, data: unknown[]): string {
  return `${HEADER}import type { ${type} } from "${importPath}";\n\nexport const ${name} = ${JSON.stringify(
    data,
    null,
    2,
  )} satisfies ${type}[];\n`;
}

function main() {
  const old = {
    categoryMeta: CATEGORY_META,
    phases: PHASES,
    checklist: VISUAL_CHECKLIST,
    filmingTips: FILMING_TIPS,
    pros: PROS,
    drills: DRILL_LIBRARY,
  } as unknown as OldContent;

  const result = migrate(old);
  if (result.problems.length > 0) {
    console.error(`Migration found ${result.problems.length} problem(s) in the old data:`);
    for (const p of result.problems) console.error(`  - ${p}`);
    process.exit(1);
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "content");
  mkdirSync(path.join(root, "techniques"), { recursive: true });
  mkdirSync(path.join(root, "pros"), { recursive: true });

  writeFileSync(path.join(root, "players.ts"), file("./schema", "Player", "players", result.players));
  writeFileSync(path.join(root, "drills.ts"), file("./schema", "Drill", "drills", result.drills));

  const categoryOf = new Map(result.techniques.map((t) => [t.id, t.category]));
  const categories = [...new Set(result.techniques.map((t) => t.category))] as CategoryId[];
  for (const c of categories) {
    const techs = result.techniques.filter((t) => t.category === c);
    const pros = result.pros.filter((p) => categoryOf.get(p.techniqueId) === c);
    writeFileSync(
      path.join(root, "techniques", `${c}.ts`),
      file("../schema", "Technique", `${camel(c)}Techniques`, techs),
    );
    writeFileSync(path.join(root, "pros", `${c}.ts`), file("../schema", "Pro", `${camel(c)}Pros`, pros));
  }

  console.log(
    `Wrote ${result.players.length} players, ${result.techniques.length} techniques, ` +
      `${result.pros.length} pros, ${result.drills.length} drills.`,
  );
  console.log(`Merged players (${result.info.mergedPlayers.length}):`);
  for (const m of result.info.mergedPlayers) console.log(`  ${m}`);
  console.log(`Disambiguated shorts (${result.info.disambiguatedShorts.length}):`);
  for (const d of result.info.disambiguatedShorts) console.log(`  ${d}`);
}

main();
