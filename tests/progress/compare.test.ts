import { describe, expect, it } from "vitest";
import { compareDetails, eligibleChoices, resolveSelection } from "@/lib/progress/compare";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistencyOk, okOutcome, sequenceOk, shotOk } from "../results/fixtures";

let n = 0;
const day = (d: number) => new Date(2026, 9, d).toISOString();
const rec = (over: Partial<AnalysisRecord>): AnalysisRecord => ({
  id: `r${n++}`,
  userId: "local",
  schemaVersion: 1,
  mode: "single",
  techniqueId: "power",
  level: "intermediate",
  result: okOutcome({ overallScore: 70 }),
  createdAt: day(10),
  ...over,
});
const single = (id: string, d: number, score: number, t = "power") =>
  rec({ id, techniqueId: t, createdAt: day(d), result: okOutcome({ overallScore: score }) });
const cons = (id: string, d: number, score: number) =>
  rec({ id, mode: "consistency", createdAt: day(d), result: consistencyOk({ sessionScore: score }) });

describe("eligibleChoices", () => {
  it("lists techniques with at least two scored sessions of one mode, latest first", () => {
    const records = [
      single("a", 1, 60),
      single("b", 5, 70),
      single("c", 2, 55, "curl"),
      single("d", 9, 61, "curl"),
      single("e", 3, 80, "chip"),
      single("f", 4, 50, "volley"),
      cons("g", 6, 50),
    ];
    expect(eligibleChoices(records).map((c) => c.techniqueId)).toEqual(["curl", "power"]);
  });

  it("does not mix modes and counts legacy as single", () => {
    const records = [
      single("a", 1, 60),
      cons("b", 2, 60),
      rec({ id: "c", createdAt: day(3), legacy: true, result: { score: 55, phaseScores: {} } }),
      cons("d", 4, 70),
    ];
    const [choice] = eligibleChoices(records);
    expect(choice.modes).toEqual(["consistency", "single"]);
    expect(eligibleChoices([single("a", 1, 60), cons("b", 2, 60)])).toEqual([]);
  });

  it("ignores unscored sessions", () => {
    const refilm = rec({
      id: "x",
      createdAt: day(3),
      result: { status: "refilm", reason: "", filmingTips: [], result: { overallScore: 0 } },
    });
    expect(eligibleChoices([single("a", 1, 60), refilm])).toEqual([]);
  });
});

describe("resolveSelection", () => {
  const records = [
    single("a", 1, 60),
    single("b", 2, 65),
    single("c", 3, 72),
    single("z", 4, 40, "curl"),
    single("y", 5, 41, "curl"),
  ];

  it("defaults to the most recently trained technique, A = previous, B = latest", () => {
    const s = resolveSelection(records, {});
    expect(s?.technique).toBe("curl");
    expect([s?.a.record.id, s?.b.record.id]).toEqual(["z", "y"]);
  });

  it("honours a valid technique and ids", () => {
    const s = resolveSelection(records, { technique: "power", a: "a", b: "c" });
    expect([s?.technique, s?.a.record.id, s?.b.record.id]).toEqual(["power", "a", "c"]);
  });

  it("falls back to defaults for invalid ids and techniques", () => {
    const s = resolveSelection(records, { technique: "power", a: "nope", b: "z" });
    expect([s?.a.record.id, s?.b.record.id]).toEqual(["b", "c"]);
    expect(resolveSelection(records, { technique: "chip" })?.technique).toBe("curl");
  });

  it("offers modes only when both are eligible, defaulting to the latest session's mode", () => {
    const both = [single("a", 1, 60), single("b", 2, 61), cons("c", 3, 50), cons("d", 4, 55), single("e", 5, 62)];
    expect(resolveSelection(both, {})?.mode).toBe("single");
    expect(resolveSelection(both, {})?.modes).toEqual(["single", "consistency"]);
    expect(resolveSelection(both, { mode: "consistency" })?.b.record.id).toBe("d");
    expect(resolveSelection(records, {})?.modes).toEqual(["single"]);
  });

  it("returns null with nothing to compare", () => {
    expect(resolveSelection([single("a", 1, 60)], {})).toBeNull();
  });
});

describe("compareDetails", () => {
  const a = rec({
    result: okOutcome({ overallScore: 60, phaseScores: { "Run-up": 70, Plant: 50 }, strengths: ["Balance"], nextStep: "Film side-on" }),
  });
  const b = rec({
    result: okOutcome({ overallScore: 75, phaseScores: { "Run-up": 66, Contact: 80 }, strengths: ["Head still"], nextStep: "Hit lower" }),
  });

  it("signs the delta as B minus A", () => {
    expect(compareDetails(a, b).delta).toBe(15);
    expect(compareDetails(b, a).delta).toBe(-15);
  });

  it("pairs phases from either side with deltas and gaps", () => {
    expect(compareDetails(a, b).phases).toEqual([
      { name: "Run-up", a: 70, b: 66, delta: -4 },
      { name: "Plant", a: 50, b: undefined, delta: undefined },
      { name: "Contact", a: undefined, b: 80, delta: undefined },
    ]);
  });

  it("carries strengths and next steps per side", () => {
    const d = compareDetails(a, b);
    expect(d.strengths).toEqual([["Balance"], ["Head still"]]);
    expect(d.nextSteps).toEqual(["Film side-on", "Hit lower"]);
  });

  it("compares consistency by consistency score and session score only", () => {
    const x = rec({ mode: "consistency", result: consistencyOk({ consistencyScore: 60, sessionScore: 62 }) });
    const y = rec({ mode: "consistency", result: consistencyOk({ consistencyScore: 70, sessionScore: 65 }) });
    const d = compareDetails(x, y);
    expect(d.delta).toBe(3);
    expect(d.consistency).toEqual({ a: 60, b: 70, delta: 10 });
    expect(d.phases).toEqual([]);
  });

  it("reads legacy records without next steps", () => {
    const l = rec({ legacy: true, result: { score: 50, phaseScores: { Plant: 40 }, strengths: ["Old"] } });
    const d = compareDetails(l, b);
    expect(d.delta).toBe(25);
    expect(d.strengths[0]).toEqual(["Old"]);
    expect(d.nextSteps[0]).toBeUndefined();
  });
});

describe("sequence records in compare", () => {
  const seq = (id: string, d: number, techniqueId: string) =>
    rec({ id, mode: "sequence", techniqueId, createdAt: day(d), result: sequenceOk({ overallScore: 95 }) });
  it("eligibleChoices ignores them, even two of them", () => {
    const base = [single("a", 1, 60), single("b", 2, 70)];
    const extra = [seq("s1", 3, "sequence"), seq("s2", 4, "sequence"), seq("s3", 5, "power"), seq("s4", 6, "power")];
    expect(eligibleChoices([...base, ...extra])).toEqual(eligibleChoices(base));
    expect(eligibleChoices(extra)).toEqual([]);
  });
});

describe("shot records in compare", () => {
  const shotR = (id: string, d: number, techniqueId: string) =>
    rec({ id, mode: "shot", techniqueId, createdAt: day(d), result: shotOk() });
  it("eligibleChoices ignores them, even two of them", () => {
    const base = [single("a", 1, 60), single("b", 2, 70)];
    const extra = [shotR("s1", 3, "shot"), shotR("s2", 4, "shot"), shotR("s3", 5, "power"), shotR("s4", 6, "power")];
    expect(eligibleChoices([...base, ...extra])).toEqual(eligibleChoices(base));
    expect(eligibleChoices(extra)).toEqual([]);
  });
});