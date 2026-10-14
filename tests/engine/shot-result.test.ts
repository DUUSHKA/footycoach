import { describe, expect, it } from "vitest";
import { contentBundle } from "@/content/bundle";
import { MISSES, SHOT_ID, SHOT_MODES, ZONES } from "@/lib/shot/ids";
import { ShotResultSchema } from "@/lib/engine/shot/result";
import { toResponseJsonSchema } from "@/lib/engine/result";

const valid = () => ({
  ballVisible: true,
  contactTime: "0:02.1",
  arrivalTime: "0:02.5",
  zone: "TR",
  zoneEvidence: "net_movement",
  shotType: "set_up",
  power: 8,
  trajectory: "dipping",
  curl: "slight",
  technique: {
    approach: "Angled run.",
    plantFoot: "Beside the ball.",
    contact: "Laces through the middle.",
    followThrough: "Across the body.",
    bodyShape: "Leaning over the ball.",
  },
  shotQuality: 74,
  summary: "A clean strike.",
  tips: ["Lean over the ball", "Plant closer"],
  toNextLevel: "Place it lower.",
  confidenceScore: 85,
  confidenceReason: "Clear view",
});

/** Collect every enum array in a JSON schema, at any depth. */
function enums(node: unknown, out: unknown[][] = []): unknown[][] {
  if (Array.isArray(node)) node.forEach((n) => enums(n, out));
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (k === "enum" && Array.isArray(v)) out.push(v);
      else enums(v, out);
    }
  }
  return out;
}

describe("ShotResultSchema", () => {
  it("parses a full valid result", () => {
    expect(ShotResultSchema.safeParse(valid()).success).toBe(true);
  });

  it("parses with penalty and freeKick extras", () => {
    const full = {
      ...valid(),
      penalty: { style: "placed", composure: 80, note: "Calm." },
      freeKick: { wallClearance: "cleared", dip: "slight", note: "Over the wall." },
    };
    expect(ShotResultSchema.safeParse(full).success).toBe(true);
  });

  it("accepts every zone and miss", () => {
    for (const zone of [...ZONES, ...MISSES]) {
      expect(ShotResultSchema.safeParse({ ...valid(), zone }).success).toBe(true);
    }
  });

  it("rejects the zone middle", () => {
    expect(ShotResultSchema.safeParse({ ...valid(), zone: "middle" }).success).toBe(false);
  });

  it("rejects power 11 and power 0", () => {
    expect(ShotResultSchema.safeParse({ ...valid(), power: 11 }).success).toBe(false);
    expect(ShotResultSchema.safeParse({ ...valid(), power: 0 }).success).toBe(false);
  });

  it("rejects more than 3 tips", () => {
    expect(ShotResultSchema.safeParse({ ...valid(), tips: ["a", "b", "c", "d"] }).success).toBe(false);
  });

  it("rejects an invented penalty style", () => {
    const bad = { ...valid(), penalty: { style: "lob", composure: 80, note: "x" } };
    expect(ShotResultSchema.safeParse(bad).success).toBe(false);
  });

  it("produces a Gemini-safe JSON schema: no $ref, every enum has at most 12 values", () => {
    const json = toResponseJsonSchema(ShotResultSchema) as { required: string[]; properties: Record<string, unknown> };
    expect(JSON.stringify(json)).not.toContain("$ref");
    expect(json.required).toEqual(expect.arrayContaining(["zone", "power", "tips"]));
    expect(json.required).not.toContain("penalty");
    expect(json.required).not.toContain("freeKick");
    expect(json.properties).toHaveProperty("penalty");
    expect(json.properties).toHaveProperty("freeKick");
    const all = enums(json);
    expect(all).toHaveLength(8); // 5 top-level + penalty.style, wallClearance, dip
    for (const e of all) expect(e.length).toBeLessThanOrEqual(12);
    // zone is the biggest enum: 9 zones + 3 misses
    expect(all.some((e) => e.length === 12)).toBe(true);
  });
});

describe("shot ids", () => {
  it("SHOT_ID is not a catalogue id", () => {
    expect(SHOT_ID).toBe("shot");
    expect(contentBundle.techniques.map((t) => t.id)).not.toContain(SHOT_ID);
  });

  it("has the three modes", () => {
    expect([...SHOT_MODES]).toEqual(["openplay", "penalty", "freekick"]);
  });
});
