import { describe, expect, it } from "vitest";
import { checkContent, cueOverlap, type ContentBundle } from "@/content/checks";
import { contentBundle } from "@/content/bundle";
import type { Drill, Player, Pro, Technique } from "@/content/schema";

const player = (id: string, gender: "m" | "f" = "m"): Player => ({
  id,
  name: id,
  short: id,
  gender,
});

const pro = (id: string, playerId: string, techniqueId: string, cues?: string[]): Pro => ({
  id,
  playerId,
  techniqueId,
  emoji: "x",
  style: "s",
  color: "#aabbcc",
  description: "d",
  cues: cues ?? ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"].map((w) => `${w}${id}`),
  mechanics: { bodyLean: "a", hipRotation: "b", armPosition: "c", headPosition: "d" },
});

const technique = (id: string): Technique => ({
  id,
  name: id,
  emoji: "x",
  category: "shooting",
  difficulty: "Beginner",
  phases: ["one"],
  checklist: ["a"],
  filmingTips: ["a"],
});

const drill = (id: string, techniqueIds: string[]): Drill => ({
  id,
  legacyKey: "shooting:1",
  name: id,
  sets: "1",
  reps: "1",
  cones: "0",
  desc: "d",
  difficulty: "Beginner",
  techniqueIds,
});

// A clean fixture: technique t1 has 3 pros incl. one female, distinct cues.
function clean(): ContentBundle {
  return {
    players: [player("p1"), player("p2"), player("p3", "f")],
    techniques: [technique("t1")],
    pros: [pro("a", "p1", "t1"), pro("b", "p2", "t1"), pro("c", "p3", "t1")],
    drills: [drill("d1", ["t1"])],
  };
}

const codes = (r: { code: string }[]) => r.map((i) => i.code);

describe("checkContent fixtures", () => {
  it("clean bundle has no issues", () => {
    const r = checkContent(clean());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("schema: reports item id and zod issue", () => {
    const b = clean();
    b.pros[0] = { ...b.pros[0], cues: ["only one"] };
    const r = checkContent(b);
    const issue = r.errors.find((i) => i.code === "schema");
    expect(issue?.ids).toContain("a");
    expect(issue?.message).toContain("a");
  });

  it("duplicate_id within a kind", () => {
    const b = clean();
    b.techniques.push(technique("t1"));
    b.drills.push(drill("d1", ["t1"]));
    const r = checkContent(b);
    const dups = r.errors.filter((i) => i.code === "duplicate_id");
    expect(dups.flatMap((i) => i.ids).sort()).toEqual(["d1", "t1"]);
  });

  it("missing_technique for pros and drills", () => {
    const b = clean();
    b.pros.push(pro("x", "p1", "nope"));
    b.drills.push(drill("d2", ["t1", "ghost"]));
    const issue = checkContent(b).errors.find((i) => i.code === "missing_technique");
    expect(issue?.ids.sort()).toEqual(["d2", "x"]);
  });

  it("missing_technique when only the first drill technique is unknown", () => {
    const b = clean();
    b.drills.push(drill("d3", ["ghost", "t1"]));
    const issue = checkContent(b).errors.find((i) => i.code === "missing_technique");
    expect(issue?.ids).toEqual(["d3"]);
  });

  it("missing_player", () => {
    const b = clean();
    b.pros.push(pro("x", "nobody", "t1"));
    const issue = checkContent(b).errors.find((i) => i.code === "missing_player");
    expect(issue?.ids).toEqual(["x"]);
  });

  it("technique_no_pros", () => {
    const b = clean();
    b.techniques.push(technique("t2"));
    const r = checkContent(b);
    expect(r.errors.find((i) => i.code === "technique_no_pros")?.ids).toEqual(["t2"]);
    expect(codes(r.warnings)).not.toContain("few_pros");
  });

  it("duplicate_player_in_technique", () => {
    const b = clean();
    b.pros.push(pro("a2", "p1", "t1"));
    const issue = checkContent(b).errors.find((i) => i.code === "duplicate_player_in_technique");
    expect(issue?.ids).toEqual(["t1"]);
  });

  it("cue_overlap above 0.20", () => {
    const b = clean();
    const same = ["shared words here", "more shared text", "plenty overlap", "again overlap", "shared words", "text here"];
    b.pros = [pro("a", "p1", "t1", same), pro("b", "p2", "t1", same), pro("c", "p3", "t1", same)];
    expect(checkContent(b).warnings.find((i) => i.code === "cue_overlap")?.ids).toEqual(["t1"]);
  });

  it("repeated_cue on 3+ pros, trimmed and case-insensitive", () => {
    const b = clean();
    b.pros[0].cues[0] = "Keep your head up";
    b.pros[1].cues[0] = "  keep your head UP ";
    b.pros[2].cues[0] = "keep your head up";
    const issue = checkContent(b).warnings.find((i) => i.code === "repeated_cue");
    expect(issue?.ids.sort()).toEqual(["a", "b", "c"]);
  });

  it("repeated_cue not raised for two pros", () => {
    const b = clean();
    b.pros[0].cues[0] = "same";
    b.pros[1].cues[0] = "same";
    expect(codes(checkContent(b).warnings)).not.toContain("repeated_cue");
  });

  it("few_pros under 3", () => {
    const b = clean();
    b.pros.pop();
    b.players[2] = player("p3", "f");
    const r = checkContent(b);
    expect(r.warnings.find((i) => i.code === "few_pros")?.ids).toEqual(["t1"]);
  });

  it("no_female_pros", () => {
    const b = clean();
    b.players[2] = player("p3", "m");
    expect(checkContent(b).warnings.find((i) => i.code === "no_female_pros")?.ids).toEqual(["t1"]);
  });
});

describe("cueOverlap", () => {
  it("is 0 for fewer than 2 pros", () => {
    expect(cueOverlap([])).toBe(0);
    expect(cueOverlap([pro("a", "p1", "t1")])).toBe(0);
  });

  it("is 1 for identical cues and 0 for disjoint, ignoring stop words", () => {
    const c1 = ["alpha bravo", "the and for", "charlie", "delta", "echo", "foxtrot"];
    const c2 = ["alpha bravo", "with not from", "charlie", "delta", "echo", "foxtrot"];
    expect(cueOverlap([pro("a", "p", "t", c1), pro("b", "p", "t", c2)])).toBe(1);
    const c3 = ["golf", "hotel", "india", "juliet", "kilo", "lima"];
    expect(cueOverlap([pro("a", "p", "t", c1), pro("b", "p", "t", c3)])).toBe(0);
  });
});

describe("real content", () => {
  const r = checkContent(contentBundle);
  it("has no errors", () => {
    expect(r.errors).toEqual([]);
  });
  it("flags drop_step cue_overlap, pancake few_pros, 21 no_female_pros (brief expected 19)", () => {
    expect(r.warnings.find((i) => i.code === "cue_overlap")?.ids).toContain("drop_step");
    expect(r.warnings.find((i) => i.code === "few_pros")?.ids).toContain("pancake");
    expect(r.warnings.find((i) => i.code === "no_female_pros")?.ids).toHaveLength(21);
  });
});
