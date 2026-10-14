import { describe, expect, it } from "vitest";
import { buildSequenceMarkers, toSequenceView } from "@/lib/results/sequenceView";
import type { AnalysisRecord } from "@/lib/store/types";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { okOutcome, sequence, sequenceOk, sequenceRefilm } from "./fixtures";

const rec = (result: unknown, over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: "q1",
  userId: "local",
  schemaVersion: 1,
  mode: "sequence",
  techniqueId: SEQUENCE_ID,
  level: "intermediate",
  result,
  createdAt: "2026-10-14T10:00:00.000Z",
  ...over,
});

const phases = (n: number) => [
  { name: "Approach", score: n },
  { name: "Execution", score: n + 1 },
  { name: "Follow-through", score: n + 2 },
  { name: "Body shape", score: n + 3 },
  { name: "Timing", score: n + 4 },
];

describe("toSequenceView", () => {
  it("maps every sequence result field", () => {
    expect(toSequenceView(rec(sequenceOk()))).toEqual({
      status: "ok",
      techniqueId: SEQUENCE_ID,
      score: 64,
      rating: "Competent",
      confidence: 82,
      confidenceReason: "Whole body in frame",
      coachSummary: "A solid run of three moves.",
      flowAnalysis: "The chain holds together until the last link.",
      techniques: [
        { number: 1, techniqueId: "inside_foot_curl", name: "Inside Foot Curl", emoji: "🌀", startTime: "0:01.0", endTime: "0:02.5", score: 74, quality: "Clean", keyObservation: "Wrapped the foot round the ball", improvement: "Open the hips earlier", phases: phases(40) },
        { number: 2, techniqueId: "shoulder_drop", name: "Shoulder Drop", emoji: "👤", startTime: "0:03.0", endTime: "0:04.5", score: 52, quality: "Rough", keyObservation: "Drop was too small", improvement: "Sell the fake with the shoulder", phases: phases(30), weakest: true },
        { number: 3, techniqueId: "driven_curl", name: "Driven Curl", emoji: "💥", startTime: "0:05.0", endTime: "0:06.5", score: 66, quality: "Decent", keyObservation: "Good contact through the ball", improvement: "Land on the striking foot", phases: phases(35) },
      ],
      transitions: [
        { from: "Inside Foot Curl", to: "Shoulder Drop", quality: "Smooth", score: 71, observation: "Quick reset after the curl" },
        { from: "Shoulder Drop", to: "Driven Curl", quality: "Hesitant", score: 55, observation: "Paused before the strike" },
      ],
      strengths: ["Clean first touch"],
      improvements: ["Keep the tempo up"],
    });
  });

  it("falls back to the id when a technique is not in the index", () => {
    const skills = sequence().skills.map((s, i) => (i === 0 ? { ...s, techniqueId: "gone_move" } : s));
    const v = toSequenceView(rec(sequenceOk({ skills })))!;
    expect(v.techniques[0]).toMatchObject({ name: "gone_move", emoji: "" });
    expect(v.transitions[0].from).toBe("gone_move");
  });

  it("marks only the first lowest-scoring technique as weakest", () => {
    const skills = sequence().skills.map((s) => ({ ...s, score: 60 }));
    const v = toSequenceView(rec(sequenceOk({ skills })))!;
    expect(v.techniques.map((t) => t.weakest)).toEqual([true, undefined, undefined]);
  });

  it("marks no weakest technique and no fix marker when only one is detected", () => {
    const v = toSequenceView(rec(sequenceOk({ skills: sequence().skills.slice(1, 2), transitions: [] })))!;
    expect(v.techniques).toHaveLength(1);
    expect(v.techniques[0].weakest).toBeUndefined();
    expect(buildSequenceMarkers(v.techniques, 9)).toEqual([{ id: "skill-1", timeSec: 3, label: "Shoulder Drop", kind: "contact" }]);
  });

  it("carries the refilm reason and at most four tips", () => {
    const v = toSequenceView(rec(sequenceRefilm()))!;
    expect(v.status).toBe("refilm");
    expect(v.refilm).toEqual({ reason: "The ball left the frame.", filmingTips: ["Film side-on at waist height, 3–5 m away.", "Film in good light."] });
  });

  it("returns null for records it cannot read", () => {
    expect(toSequenceView(rec({ status: "error", message: "x" }))).toBeNull();
    expect(toSequenceView(rec(okOutcome()))).toBeNull();
    expect(toSequenceView(rec(sequenceOk(), { mode: "single" }))).toBeNull();
  });
});

describe("buildSequenceMarkers", () => {
  const techniques = toSequenceView(rec(sequenceOk()))!.techniques;

  it("adds one marker per technique at its start, the weakest as a fix", () => {
    expect(buildSequenceMarkers(techniques, 9)).toEqual([
      { id: "skill-1", timeSec: 1, label: "Inside Foot Curl", kind: "contact" },
      { id: "skill-2", timeSec: 3, label: "Shoulder Drop", kind: "fix" },
      { id: "skill-3", timeSec: 5, label: "Driven Curl", kind: "contact" },
    ]);
  });

  it("skips malformed, out-of-range and end-before-start times", () => {
    const bad = [
      { ...techniques[0], startTime: "soon" },
      { ...techniques[1], startTime: "0:12.0", endTime: "0:13.0" },
      { ...techniques[2], startTime: "0:05.0", endTime: "0:04.0" },
    ];
    expect(buildSequenceMarkers(bad, 9)).toEqual([]);
    const lateEnd = [{ ...techniques[0], endTime: "0:12.0" }, { ...techniques[1], endTime: "later" }, techniques[2]];
    expect(buildSequenceMarkers(lateEnd, 9).map((m) => m.id)).toEqual(["skill-3"]);
  });
});
