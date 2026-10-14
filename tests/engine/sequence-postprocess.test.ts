import { describe, expect, it } from "vitest";
import { contentBundle } from "@/content/bundle";
import { CONSISTENCY_MODE, SINGLE_MODE } from "@/lib/engine/modes";
import {
  normalizeSequence,
  SEQUENCE_FILMING_TIPS,
  sequencePostProcess,
} from "@/lib/engine/sequence/postprocess";
import type { SequenceResult } from "@/lib/engine/sequence/result";
import { SEQUENCE_ID } from "@/lib/sequence/ids";

const firstId = contentBundle.techniques[0].id;

const skill = (score = 70) => ({
  techniqueId: firstId,
  startTime: "0:01.0",
  endTime: "0:02.0",
  score,
  quality: "decent" as const,
  keyObservation: "obs",
  improvement: "imp",
  phaseScores: { approach: 60, execution: 60, followThrough: 60, bodyShape: 60, timing: 60 },
});

const tr = (fromSkill: number, toSkill: number, observation = "o") => ({
  fromSkill,
  toSkill,
  quality: "smooth" as const,
  score: 65,
  observation,
});

const result = (over: Partial<SequenceResult> = {}): SequenceResult => ({
  skills: [skill(), skill(), skill()],
  transitions: [tr(1, 2), tr(2, 3)],
  overallScore: 60,
  sequenceRating: "developing",
  flowAnalysis: "f",
  strengths: [],
  improvements: [],
  coachSummary: "c",
  confidenceScore: 80,
  confidenceReason: "clear",
  ...over,
});

const ctx = (level = "beginner") => ({ techniqueId: SEQUENCE_ID, level });

const TIPS = [
  "Film side-on at waist height, 3–5 m away.",
  "Keep your whole body and the ball in frame the whole time.",
  "Do 2–6 techniques back to back, with a short pause between them.",
  "Film in good light.",
];

describe("normalizeSequence", () => {
  it("keeps valid neighbour transitions", () => {
    expect(normalizeSequence(result()).transitions).toEqual([tr(1, 2), tr(2, 3)]);
  });

  it("drops 1→3, 3→4 with three skills and a duplicate 1→2 (first wins); does not mutate", () => {
    const r = result({ transitions: [tr(1, 2, "first"), tr(1, 3), tr(3, 4), tr(1, 2, "dup"), tr(2, 3)] });
    const n = normalizeSequence(r);
    expect(n.transitions).toEqual([tr(1, 2, "first"), tr(2, 3)]);
    expect(r.transitions).toHaveLength(5);
    expect(n).not.toBe(r);
  });

  it("drops fromSkill 0", () => {
    expect(normalizeSequence(result({ transitions: [tr(0, 1)] })).transitions).toEqual([]);
  });
});

describe("sequencePostProcess", () => {
  it("has the four sequence filming tips", () => {
    expect(SEQUENCE_FILMING_TIPS).toEqual(TIPS);
  });

  it("refilms with the exact reason when no techniques were found", () => {
    const o = sequencePostProcess(result({ skills: [], transitions: [] }), ctx());
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe("No techniques were found. Film 2–6 techniques back to back.");
    expect(o.filmingTips).toEqual(TIPS);
  });

  it("refilms below 50 confidence with the sequence tips", () => {
    const o = sequencePostProcess(result({ confidenceScore: 49, confidenceReason: "blurry" }), ctx());
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe("blurry");
    expect(o.filmingTips).toEqual(TIPS);
  });

  it("does not refilm at exactly 50", () => {
    expect(sequencePostProcess(result({ confidenceScore: 50 }), ctx()).status).toBe("ok");
  });

  it("applies no level change: 60 stays 60 at beginner", () => {
    const o = sequencePostProcess(result({ skills: [skill(60)], transitions: [] }), ctx("beginner"));
    expect(o.status).toBe("ok");
    if (o.status !== "ok") return;
    expect(o.result.overallScore).toBe(60);
    expect(o.result.skills[0].score).toBe(60);
    expect(o.result.skills[0].phaseScores.approach).toBe(60);
  });

  it("accepts a single technique with no transitions", () => {
    expect(sequencePostProcess(result({ skills: [skill()], transitions: [] }), ctx()).status).toBe("ok");
  });

  it("normalizes transitions in the outcome", () => {
    const o = sequencePostProcess(result({ transitions: [tr(1, 3)] }), ctx());
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.transitions).toEqual([]);
  });
});

describe("needsTechnique", () => {
  it("is true for single and consistency", () => {
    expect(SINGLE_MODE.needsTechnique).toBe(true);
    expect(CONSISTENCY_MODE.needsTechnique).toBe(true);
  });
});
