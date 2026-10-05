import {
  DrillSchema,
  PlayerSchema,
  ProSchema,
  TechniqueSchema,
  type Drill,
  type Player,
  type Pro,
  type Technique,
} from "./schema";

export interface Issue {
  code: string;
  message: string;
  ids: string[];
}

export interface ContentBundle {
  players: Player[];
  pros: Pro[];
  techniques: Technique[];
  drills: Drill[];
}

const OVERLAP_LIMIT = 0.2;
const MIN_PROS = 3;
const REPEATED_CUE_COUNT = 3;
const STOP_WORDS = new Set(
  "the and for with not from into that this than then their them its you your are".split(" "),
);

function cueWords(pro: Pro): Set<string> {
  const words = pro.cues.join(" ").toLowerCase().match(/[a-z]+/g) ?? [];
  return new Set(words.filter((w) => w.length > 2 && !STOP_WORDS.has(w)));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

/** Mean pairwise Jaccard similarity of the pros' cue word sets; 0 for fewer than 2 pros. */
export function cueOverlap(pros: Pro[]): number {
  if (pros.length < 2) return 0;
  const sets = pros.map(cueWords);
  let total = 0;
  let pairs = 0;
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      total += jaccard(sets[i], sets[j]);
      pairs++;
    }
  }
  return total / pairs;
}

function group<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = m.get(k);
    if (list) list.push(item);
    else m.set(k, [item]);
  }
  return m;
}

interface ZodLike {
  safeParse: (v: unknown) => {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  };
}

function schemaIssues(kind: string, items: { id?: unknown }[], schema: ZodLike): Issue[] {
  const out: Issue[] = [];
  items.forEach((item, i) => {
    const res = schema.safeParse(item);
    if (res.success) return;
    const id = typeof item.id === "string" ? item.id : `${kind}[${i}]`;
    const detail = (res.error?.issues ?? [])
      .map((z) => `${z.path.map(String).join(".") || "(root)"}: ${z.message}`)
      .join("; ");
    out.push({ code: "schema", message: `${kind} "${id}" failed schema: ${detail}`, ids: [id] });
  });
  return out;
}

function duplicateIds(kind: string, items: { id: string }[]): Issue[] {
  const dups = [...group(items, (i) => i.id)].filter(([, l]) => l.length > 1).map(([id]) => id);
  return dups.length ? [{ code: "duplicate_id", message: `Duplicate ${kind} ids`, ids: dups }] : [];
}

function issueIfAny(code: string, message: string, ids: string[]): Issue[] {
  return ids.length ? [{ code, message, ids }] : [];
}

export function checkContent(c: ContentBundle): { errors: Issue[]; warnings: Issue[] } {
  const errors: Issue[] = [
    ...schemaIssues("player", c.players, PlayerSchema),
    ...schemaIssues("pro", c.pros, ProSchema),
    ...schemaIssues("technique", c.techniques, TechniqueSchema),
    ...schemaIssues("drill", c.drills, DrillSchema),
    ...duplicateIds("player", c.players),
    ...duplicateIds("pro", c.pros),
    ...duplicateIds("technique", c.techniques),
    ...duplicateIds("drill", c.drills),
  ];

  const playerById = new Map(c.players.map((p) => [p.id, p]));
  const techniqueIds = new Set(c.techniques.map((t) => t.id));
  const prosByTechnique = group(c.pros, (p) => p.techniqueId);

  const missingTech = [
    ...c.pros.filter((p) => !techniqueIds.has(p.techniqueId)).map((p) => p.id),
    ...c.drills.filter((d) => d.techniqueIds.some((t) => !techniqueIds.has(t))).map((d) => d.id),
  ];
  errors.push(
    ...issueIfAny("missing_technique", "Pro or drill references an unknown technique", missingTech),
    ...issueIfAny(
      "missing_player",
      "Pro references an unknown player",
      c.pros.filter((p) => !playerById.has(p.playerId)).map((p) => p.id),
    ),
    ...issueIfAny(
      "technique_no_pros",
      "Technique has no pros",
      c.techniques.filter((t) => !prosByTechnique.has(t.id)).map((t) => t.id),
    ),
    ...issueIfAny(
      "duplicate_player_in_technique",
      "Same player appears twice in one technique",
      [...prosByTechnique]
        .filter(([, pros]) => new Set(pros.map((p) => p.playerId)).size < pros.length)
        .map(([id]) => id),
    ),
  );

  const overlapping: string[] = [];
  const few: string[] = [];
  const noFemale: string[] = [];
  for (const t of c.techniques) {
    const pros = prosByTechnique.get(t.id) ?? [];
    if (pros.length === 0) continue; // already reported as an error
    if (cueOverlap(pros) > OVERLAP_LIMIT) overlapping.push(t.id);
    if (pros.length < MIN_PROS) few.push(t.id);
    if (!pros.some((p) => playerById.get(p.playerId)?.gender === "f")) noFemale.push(t.id);
  }
  const warnings: Issue[] = [
    ...issueIfAny("cue_overlap", `Pros share many cue words (mean Jaccard above ${OVERLAP_LIMIT})`, overlapping),
    ...issueIfAny("few_pros", `Technique has fewer than ${MIN_PROS} pros`, few),
    ...issueIfAny("no_female_pros", "Technique has no female pros", noFemale),
  ];

  const byCue = new Map<string, Set<string>>();
  for (const p of c.pros) {
    for (const cue of p.cues) {
      const k = cue.trim().toLowerCase();
      if (!byCue.has(k)) byCue.set(k, new Set());
      byCue.get(k)!.add(p.id);
    }
  }
  const repeated = [...byCue].filter(([, ids]) => ids.size >= REPEATED_CUE_COUNT);
  if (repeated.length) {
    warnings.push({
      code: "repeated_cue",
      message: `Identical cue text on ${REPEATED_CUE_COUNT}+ pros (${repeated.length} cues, e.g. "${repeated[0][0]}")`,
      ids: [...new Set(repeated.flatMap(([, ids]) => [...ids]))],
    });
  }

  return { errors, warnings };
}
