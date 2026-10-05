import { existsSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { normalizeName } from "@/scripts/migrate/normalize";
import { migrate } from "@/scripts/migrate/migrate";
import type { OldContent, OldPro } from "@/scripts/migrate/types";
import {
  DrillSchema,
  PlayerSchema,
  ProSchema,
  TechniqueSchema,
} from "@/content/schema";
import type { MigrationResult } from "@/scripts/migrate/types";

// old/ is gitignored, so the real-data checks only run where it exists.
const OLD_DATA = path.resolve("old/app/data");
const HAS_OLD = existsSync(path.join(OLD_DATA, "pros.ts"));
const loadOld = (name: string): Promise<Record<string, unknown>> =>
  import(/* @vite-ignore */ path.join(OLD_DATA, `${name}.ts`));

function pro(id: string, name: string, short: string): OldPro {
  return {
    id,
    name,
    short,
    img: "⚽",
    style: "Style",
    color: "#112233",
    description: "Desc",
    cues: ["a", "b", "c", "d", "e", "f"],
    mechanics: { bodyLean: "x", hipRotation: "x", armPosition: "x", headPosition: "x" },
  };
}

function drill(name: string) {
  return { name, sets: "3", reps: "10", cones: "2", desc: "d", difficulty: "Beginner", skillIds: ["power"] };
}

function fixture(over: Partial<OldContent> = {}): OldContent {
  return {
    categoryMeta: {
      shooting: {
        skills: [{ id: "power", name: "Power Shot", emoji: "⚡", aka: "", difficulty: "Beginner" }],
      },
      firsttouch: {
        skills: [{ id: "cushion", name: "Cushion", emoji: "🧲", aka: "Soft", difficulty: "Beginner" }],
      },
    },
    phases: { power: ["Approach"], cushion: ["Receive"] },
    checklist: { power: ["Plant foot"], cushion: ["Soft foot"] },
    filmingTips: { power: ["Side on"], cushion: ["Low angle"] },
    pros: { power: [], cushion: [] },
    drills: { shooting: [] },
    ...over,
  };
}

describe("normalizeName", () => {
  it("merges spelling variants", () => {
    expect(normalizeName("N'Golo Kanté")).toBe("ngolokante");
    expect(normalizeName("N Golo Kante")).toBe("ngolokante");
  });
});

describe("migrate (synthetic)", () => {
  it("merges the two Kante spellings into one player, most frequent spelling wins", () => {
    const old = fixture({
      pros: {
        power: [pro("kante_a", "N'Golo Kanté", "Kanté"), pro("kante_b", "N Golo Kante", "Kante")],
        cushion: [pro("kante_c", "N Golo Kante", "Kante")],
      },
    });
    const r = migrate(old);
    expect(r.players).toHaveLength(1);
    expect(r.players[0]).toEqual({ id: "n-golo-kante", name: "N Golo Kante", short: "Kante", gender: "m" });
    expect(r.pros.map((p) => p.playerId)).toEqual(["n-golo-kante", "n-golo-kante", "n-golo-kante"]);
  });

  it("slugs a plain name and removes apostrophes", () => {
    const r = migrate(fixture({ pros: { power: [pro("m", "Lionel Messi", "Messi"), pro("o", "Dara O'Shea", "O'Shea")], cushion: [] } }));
    expect(r.players.map((p) => p.id)).toEqual(["lionel-messi", "dara-oshea"]);
  });

  it("disambiguates shared short names", () => {
    const r = migrate(
      fixture({
        pros: { power: [pro("a", "Moises Caicedo", "Caicedo"), pro("b", "Luis Caicedo", "Caicedo")], cushion: [] },
      }),
    );
    expect(r.players.map((p) => p.short).sort()).toEqual(["L. Caicedo", "M. Caicedo"]);
  });

  it("sets gender f for f_ ids", () => {
    const r = migrate(fixture({ pros: { power: [pro("f_putellas_x", "Alexia Putellas", "Putellas")], cushion: [] } }));
    expect(r.players[0].gender).toBe("f");
  });

  it("maps pro fields: techniqueId from key, img to emoji", () => {
    const r = migrate(fixture({ pros: { power: [], cushion: [pro("z", "Zed One", "Zed")] } }));
    expect(r.pros[0]).toMatchObject({ id: "z", techniqueId: "cushion", emoji: "⚽" });
  });

  it("maps categories and aliases for techniques", () => {
    const r = migrate(fixture());
    expect(r.techniques[0]).not.toHaveProperty("alias");
    expect(r.techniques[1]).toMatchObject({ id: "cushion", category: "first_touch", alias: "Soft" });
  });

  it("slugs drill ids, suffixes repeats, and uses the old category key in legacyKey", () => {
    const r = migrate(
      fixture({ drills: { shooting: [drill("Dan's Drill!"), drill("Dan's Drill!"), drill("Other")], firsttouch: [drill("Dan's Drill!")] } }),
    );
    expect(r.drills.map((d) => d.id)).toEqual(["dans-drill", "dans-drill-2", "other", "dans-drill-3"]);
    expect(r.drills[0].legacyKey).toBe("shooting:0");
    expect(r.drills[3].legacyKey).toBe("firsttouch:0");
    expect(r.drills[0].techniqueIds).toEqual(["power"]);
  });

  it("reports problems instead of dropping data", () => {
    const old = fixture({ phases: { power: [] }, drills: { shooting: [{ ...drill("X"), skillIds: ["nope"] }] } });
    const r = migrate(old);
    expect(r.problems.some((p) => p.includes("technique power"))).toBe(true);
    expect(r.problems.some((p) => p.includes("unknown skill id nope"))).toBe(true);
  });
});

describe.skipIf(!HAS_OLD)("migrate (real old data)", () => {
  let r: MigrationResult;
  let PROS: OldContent["pros"];
  beforeAll(async () => {
    const pros = await loadOld("pros");
    const cat = await loadOld("categories");
    PROS = pros.PROS as OldContent["pros"];
    r = migrate({
      categoryMeta: cat.CATEGORY_META,
      phases: cat.PHASES,
      checklist: cat.VISUAL_CHECKLIST,
      filmingTips: cat.FILMING_TIPS,
      pros: PROS,
      drills: cat.DRILL_LIBRARY,
    } as unknown as OldContent);
  });

  it("has no problems", () => {
    expect(r.problems).toEqual([]);
  });

  it("has the expected counts", () => {
    expect(r.techniques).toHaveLength(103);
    expect(r.pros).toHaveLength(613);
    // Brief said 97, but DRILL_LIBRARY really contains 96 drills (the 97th "name:" match is its type annotation).
    expect(r.drills).toHaveLength(96);
  });

  it("keeps the set of pro ids exactly", () => {
    const oldIds = Object.values(PROS).flatMap((l) => l.map((p) => p.id)).sort();
    expect(r.pros.map((p) => p.id).sort()).toEqual(oldIds);
  });

  it("every output item parses with its schema", () => {
    for (const x of r.players) PlayerSchema.parse(x);
    for (const x of r.pros) ProSchema.parse(x);
    for (const x of r.techniques) TechniqueSchema.parse(x);
    for (const x of r.drills) DrillSchema.parse(x);
  });

  it("has unique ids and valid references", () => {
    expect(new Set(r.players.map((p) => p.id)).size).toBe(r.players.length);
    expect(new Set(r.players.map((p) => p.short)).size).toBe(r.players.length);
    expect(new Set(r.drills.map((d) => d.id)).size).toBe(r.drills.length);
    const players = new Set(r.players.map((p) => p.id));
    const techs = new Set(r.techniques.map((t) => t.id));
    for (const p of r.pros) {
      expect(players.has(p.playerId)).toBe(true);
      expect(techs.has(p.techniqueId)).toBe(true);
    }
  });

  it("first shooting drill has legacyKey shooting:0", () => {
    expect(r.drills[0].legacyKey).toBe("shooting:0");
  });
});
