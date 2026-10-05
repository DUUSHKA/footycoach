import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { contentBundle } from "@/content/bundle";
import { techniqueIndex, loadProsForCategory } from "@/content/client";
import { getPlayer, getPros, getTechnique } from "@/content/index";

const genderOf = (id: string) => getPlayer(id)?.gender;

describe("content access", () => {
  it("looks up techniques and players by id", () => {
    expect(getTechnique("inside_foot_curl")?.category).toBe("shooting");
    expect(getTechnique("nope")).toBeUndefined();
    expect(getPlayer(contentBundle.players[0].id)).toBeDefined();
  });

  it("female pref returns only female players, no fallback", () => {
    const { pros, fallback } = getPros("inside_foot_curl", "female");
    expect(fallback).toBe(false);
    expect(pros.length).toBeGreaterThan(0);
    expect(pros.every((p) => genderOf(p.playerId) === "f")).toBe(true);
  });

  it("male pref excludes female players", () => {
    const { pros, fallback } = getPros("inside_foot_curl", "male");
    expect(fallback).toBe(false);
    expect(pros.length).toBeGreaterThan(0);
    expect(pros.every((p) => genderOf(p.playerId) === "m")).toBe(true);
  });

  it("all pref returns every pro in stored order", () => {
    const stored = contentBundle.pros.filter((p) => p.techniqueId === "inside_foot_curl");
    expect(getPros("inside_foot_curl", "all")).toEqual({ pros: stored, fallback: false });
  });

  it("falls back to all pros when no pro matches the preference", () => {
    const tech = contentBundle.techniques.find((t) => {
      const pros = contentBundle.pros.filter((p) => p.techniqueId === t.id);
      return pros.length > 0 && !pros.some((p) => genderOf(p.playerId) === "f");
    });
    expect(tech).toBeDefined();
    const all = contentBundle.pros.filter((p) => p.techniqueId === tech!.id);
    const res = getPros(tech!.id, "female");
    expect(res.fallback).toBe(true);
    expect(res.pros).toEqual(all);
  });

  it("returns empty for unknown technique", () => {
    expect(getPros("nope", "female")).toEqual({ pros: [], fallback: false });
  });
});

describe("content client", () => {
  it("techniqueIndex has 103 light entries", () => {
    expect(techniqueIndex).toHaveLength(103);
    expect(Object.keys(techniqueIndex[0]).sort()).toEqual(
      ["category", "difficulty", "emoji", "id", "name"],
    );
  });

  it("has no static import of ./pros or ./bundle", () => {
    const src = readFileSync(join(process.cwd(), "content/client.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']\.\/pros/);
    expect(src).not.toMatch(/from\s+["']\.\/bundle/);
  });

  it("loadProsForCategory returns only that category's pros and their players", async () => {
    const ids = new Set(
      contentBundle.techniques.filter((t) => t.category === "first_touch").map((t) => t.id),
    );
    const { pros, players } = await loadProsForCategory("first_touch");
    expect(pros.length).toBeGreaterThan(0);
    expect(pros.every((p) => ids.has(p.techniqueId))).toBe(true);
    const refs = new Set(pros.map((p) => p.playerId));
    expect(new Set(players.map((p) => p.id))).toEqual(refs);
  });
});
