import { z } from "zod";
import {
  DrillSchema,
  PlayerSchema,
  ProSchema,
  TechniqueSchema,
  type CategoryId,
  type Drill,
  type Player,
  type Pro,
  type Technique,
} from "../../content/schema";
import { normalizeName, slugify } from "./normalize";
import type { MigrationResult, OldContent, OldPro } from "./types";

export const CATEGORY_MAP: Record<string, CategoryId> = {
  shooting: "shooting",
  dribbling: "dribbling",
  passing: "passing",
  firsttouch: "first_touch",
  defending: "defending",
  physical: "physical",
  freestyle: "freestyle",
  setpieces: "set_pieces",
};

/** Most frequent value; ties go to the one that appears first. */
function mostFrequent(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = values[0];
  let bestCount = 0;
  for (const [v, c] of counts) {
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

function validate<T>(schema: z.ZodType<T>, value: unknown, label: string, problems: string[]): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    for (const issue of r.error.issues) {
      problems.push(`${label}: ${issue.path.join(".") || "(root)"} ${issue.message}`);
    }
    return value as T;
  }
  return r.data;
}

interface ProEntry {
  oldPro: OldPro;
  techniqueId: string;
  order: number;
}

export function migrate(old: OldContent): MigrationResult {
  const problems: string[] = [];

  const techniques: Technique[] = [];
  const knownTechniques = new Set<string>();
  for (const [oldKey, meta] of Object.entries(old.categoryMeta)) {
    const category = CATEGORY_MAP[oldKey];
    if (!category) {
      problems.push(`category ${oldKey}: no CategoryId mapping`);
      continue;
    }
    for (const skill of meta.skills) {
      knownTechniques.add(skill.id);
      const t = {
        id: skill.id,
        name: skill.name,
        emoji: skill.emoji,
        ...(skill.aka ? { alias: skill.aka } : {}),
        category,
        difficulty: skill.difficulty,
        phases: old.phases[skill.id] ?? [],
        checklist: old.checklist[skill.id] ?? [],
        filmingTips: old.filmingTips[skill.id] ?? [],
      };
      techniques.push(validate(TechniqueSchema, t, `technique ${skill.id}`, problems) as Technique);
    }
  }

  // Group pros by normalized name (player merge key), keeping file order.
  const groups = new Map<string, ProEntry[]>();
  let order = 0;
  for (const [techniqueId, list] of Object.entries(old.pros)) {
    if (!knownTechniques.has(techniqueId)) problems.push(`pros key ${techniqueId}: unknown technique id`);
    for (const oldPro of list) {
      const key = normalizeName(oldPro.name);
      const entry = { oldPro, techniqueId, order: order++ };
      const g = groups.get(key);
      if (g) g.push(entry);
      else groups.set(key, [entry]);
    }
  }

  const players: Player[] = [];
  const playerIdByKey = new Map<string, string>();
  const mergedPlayers: string[] = [];
  for (const [key, entries] of groups) {
    const names = entries.map((e) => e.oldPro.name);
    const name = mostFrequent(names);
    const distinct = [...new Set(names)];
    if (distinct.length > 1) mergedPlayers.push(`${distinct.join(" | ")} -> ${name}`);
    const id = slugify(name);
    playerIdByKey.set(key, id);
    const genders = new Set(entries.map((e) => (e.oldPro.id.startsWith("f_") ? "f" : "m")));
    if (genders.size > 1) problems.push(`player ${id}: mixed gender across pro ids`);
    players.push({
      id,
      name,
      short: mostFrequent(entries.map((e) => e.oldPro.short)),
      gender: genders.has("f") ? "f" : "m",
    });
  }

  // Players sharing a short name both get "<first initial>. <short>".
  const disambiguatedShorts: string[] = [];
  const byShort = new Map<string, Player[]>();
  for (const p of players) byShort.set(p.short, [...(byShort.get(p.short) ?? []), p]);
  for (const [short, group] of byShort) {
    if (group.length < 2) continue;
    for (const p of group) {
      p.short = `${p.name.trim().charAt(0).toUpperCase()}. ${short}`;
      disambiguatedShorts.push(`${short} -> ${p.short} (${p.id})`);
    }
  }
  const seenShorts = new Set<string>();
  const seenPlayerIds = new Set<string>();
  for (const p of players) {
    if (seenShorts.has(p.short)) problems.push(`player ${p.id}: short "${p.short}" still not unique`);
    seenShorts.add(p.short);
    if (seenPlayerIds.has(p.id)) problems.push(`player id ${p.id}: duplicate`);
    seenPlayerIds.add(p.id);
    validate(PlayerSchema, p, `player ${p.id}`, problems);
  }

  // Pros, back in original file order.
  const pros: Pro[] = [];
  const flat = [...groups.values()].flat().sort((a, b) => a.order - b.order);
  const seenProIds = new Set<string>();
  for (const { oldPro, techniqueId } of flat) {
    if (seenProIds.has(oldPro.id)) problems.push(`pro id ${oldPro.id}: duplicate`);
    seenProIds.add(oldPro.id);
    const pro = {
      id: oldPro.id,
      playerId: playerIdByKey.get(normalizeName(oldPro.name)),
      techniqueId,
      emoji: oldPro.img,
      style: oldPro.style,
      color: oldPro.color,
      description: oldPro.description,
      cues: oldPro.cues,
      mechanics: oldPro.mechanics,
    };
    pros.push(validate(ProSchema, pro, `pro ${oldPro.id}`, problems) as Pro);
  }

  const drills: Drill[] = [];
  const slugCounts = new Map<string, number>();
  for (const [oldKey, list] of Object.entries(old.drills)) {
    list.forEach((d, index) => {
      const base = slugify(d.name);
      const count = (slugCounts.get(base) ?? 0) + 1;
      slugCounts.set(base, count);
      for (const s of d.skillIds) {
        if (!knownTechniques.has(s)) problems.push(`drill ${oldKey}:${index} (${d.name}): unknown skill id ${s}`);
      }
      const drill = {
        id: count === 1 ? base : `${base}-${count}`,
        legacyKey: `${oldKey}:${index}`,
        name: d.name,
        sets: d.sets,
        reps: d.reps,
        cones: d.cones,
        desc: d.desc,
        difficulty: d.difficulty,
        techniqueIds: d.skillIds,
      };
      drills.push(validate(DrillSchema, drill, `drill ${oldKey}:${index}`, problems) as Drill);
    });
  }

  return { players, pros, techniques, drills, problems, info: { mergedPlayers, disambiguatedShorts } };
}
