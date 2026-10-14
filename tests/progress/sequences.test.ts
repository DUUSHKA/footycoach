import { describe, expect, it } from "vitest";
import { recentSequences } from "@/lib/progress/sequences";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import type { AnalysisRecord } from "@/lib/store/types";
import { sequence, sequenceOk, sequenceRefilm } from "../results/fixtures";

let n = 0;
const day = (d: number) => new Date(2026, 9, d).toISOString();
export const seqRec = (over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: `s${n++}`,
  userId: "local",
  schemaVersion: 1,
  mode: "sequence",
  techniqueId: SEQUENCE_ID,
  level: "intermediate",
  result: sequenceOk(),
  createdAt: day(10),
  ...over,
});
const skill = (techniqueId: string) => sequence().skills[0] && { ...sequence().skills[0], techniqueId };

describe("recentSequences", () => {
  it("maps ok and refilm records, newest first", () => {
    const ok = seqRec({ id: "ok", createdAt: day(5), result: sequenceOk({ overallScore: 95 }) });
    const re = seqRec({ id: "re", createdAt: day(9), result: sequenceRefilm() });
    expect(recentSequences([ok, re])).toEqual([
      { id: "re", createdAt: day(9), count: 3, score: null, names: expect.any(Array) },
      { id: "ok", createdAt: day(5), count: 3, score: 95, names: expect.any(Array) },
    ]);
  });

  it("lists the first three names then +n more", () => {
    const three = recentSequences([seqRec()])[0];
    expect(three.names).toHaveLength(3);
    expect(three.names.some((x) => x.startsWith("+"))).toBe(false);
    const five = ["inside_foot_curl", "shoulder_drop", "driven_curl", "inside_foot_curl", "shoulder_drop"].map(skill);
    const r = recentSequences([seqRec({ result: sequenceOk({ skills: five as never }) })])[0];
    expect(r.count).toBe(5);
    expect(r.names).toHaveLength(4);
    expect(r.names[3]).toBe("+2 more");
  });

  it("ignores other modes, legacy, errors and malformed results", () => {
    const junk = [
      seqRec({ mode: "single" }),
      seqRec({ legacy: true }),
      seqRec({ result: { status: "error", message: "x" } }),
      seqRec({ result: null }),
      seqRec({ result: { status: "ok", result: { skills: "no" } } }),
    ];
    expect(recentSequences(junk)).toEqual([]);
  });

  it("caps at n, default 10", () => {
    const many = Array.from({ length: 12 }, (_, i) => seqRec({ createdAt: day(i + 1) }));
    expect(recentSequences(many)).toHaveLength(10);
    expect(recentSequences(many, 3).map((s) => s.createdAt)).toEqual([day(12), day(11), day(10)]);
  });
});
