import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { getPros, getTechnique } from "@/content";
import { ConsistencyResultSchema } from "@/lib/engine/consistency/result";
import { SingleResultSchema } from "@/lib/engine/result";
import { ShotResultSchema } from "@/lib/engine/shot/result";
import { ExportFileSchema } from "@/lib/store/schemas";

const file = ExportFileSchema.parse(JSON.parse(readFileSync("examples/sample-data.json", "utf8")));
const schemas = { single: SingleResultSchema, consistency: ConsistencyResultSchema, shot: ShotResultSchema };

it.each(file.analyses)("$id matches the current $mode result schema", (a) => {
  const { result } = a.result as { result: { matchedProId?: string; phaseScores?: Record<string, number> } };
  expect(schemas[a.mode as keyof typeof schemas].safeParse(result).error).toBeUndefined();
  if (a.mode === "shot") return;
  const technique = getTechnique(a.techniqueId);
  expect(technique).toBeDefined();
  if (result.phaseScores) expect(Object.keys(result.phaseScores)).toEqual(technique!.phases);
  if (result.matchedProId) {
    expect(getPros(a.techniqueId, "all").pros.map((p) => p.id)).toContain(result.matchedProId);
  }
});
