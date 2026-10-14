import { describe, expect, it, vi } from "vitest";
import { contentBundle } from "@/content/bundle";
import { SEQUENCE_ID, SEQUENCE_PHASES, SEQUENCE_PHASE_LABELS } from "@/lib/sequence/ids";
import { SEQUENCE_TECHNIQUE, SequenceResultSchema } from "@/lib/engine/sequence/result";
import { toResponseJsonSchema } from "@/lib/engine/result";
import { generateJson } from "@/lib/engine/gemini";

const firstId = contentBundle.techniques[0].id;

const skill = (n: number) => ({
  techniqueId: firstId,
  startTime: `0:0${n}.0`,
  endTime: `0:0${n + 1}.0`,
  score: 70,
  quality: "decent",
  keyObservation: "Good plant",
  improvement: "Open the hips",
  phaseScores: { approach: 70, execution: 65, followThrough: 60, bodyShape: 72, timing: 68 },
});

const valid = () => ({
  skills: [skill(1), skill(3)],
  transitions: [{ fromSkill: 1, toSkill: 2, quality: "smooth", score: 66, observation: "Quick reset" }],
  overallScore: 68,
  sequenceRating: "competent",
  flowAnalysis: "Flows well.",
  strengths: ["balance"],
  improvements: ["pace"],
  coachSummary: "Solid.",
  confidenceScore: 80,
  confidenceReason: "Clear view",
});

describe("SequenceResultSchema", () => {
  it("parses a full valid result", () => {
    expect(SequenceResultSchema.safeParse(valid()).success).toBe(true);
  });

  it("parses an empty skills array", () => {
    expect(SequenceResultSchema.safeParse({ ...valid(), skills: [] }).success).toBe(true);
  });

  it("rejects an unknown techniqueId", () => {
    const bad = valid();
    bad.skills[0].techniqueId = "not-a-technique";
    expect(SequenceResultSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects quality great", () => {
    const bad = valid();
    bad.skills[0].quality = "great";
    expect(SequenceResultSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an invented transition quality", () => {
    const bad = valid();
    bad.transitions[0].quality = "okay";
    expect(SequenceResultSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an invented sequenceRating", () => {
    expect(SequenceResultSchema.safeParse({ ...valid(), sequenceRating: "good" }).success).toBe(false);
  });

  it("rejects 11 skills", () => {
    const bad = { ...valid(), skills: Array.from({ length: 11 }, (_, i) => skill(i % 8)) };
    expect(SequenceResultSchema.safeParse(bad).success).toBe(false);
  });

  it("produces a Gemini-safe JSON schema with techniqueId as a plain string", () => {
    // Gemini rejects the ~100-id enum (live 400 INVALID_ARGUMENT); Zod still enforces it on parse.
    const json = toResponseJsonSchema(SequenceResultSchema) as {
      required: string[];
      properties: { skills: { items: { properties: Record<string, unknown> } } };
    };
    expect(json.required).toEqual(expect.arrayContaining(["skills", "overallScore"]));
    const item = json.properties.skills.items.properties;
    expect(item.techniqueId).toEqual({ type: "string" });
    expect(item.quality).toMatchObject({ enum: ["clean", "decent", "rough", "poor"] });
    const text = JSON.stringify(json);
    expect(text).not.toContain(`"${firstId}"`);
    expect(text).not.toContain("$ref");
    expect(text).not.toMatch(/"additionalProperties":(true|false)/);
  });

  it("gives a schema failure when the model returns an unknown techniqueId", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const bad = valid();
    bad.skills[0].techniqueId = "not-a-technique";
    const body = { candidates: [{ content: { parts: [{ text: JSON.stringify(bad) }] } }] };
    const f = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    const r = await generateJson(
      { model: "m", fileUri: "f", mimeType: "video/mp4", prompt: "p", fps: null, videoProcessing: "fixedFps", schema: SequenceResultSchema },
      f as unknown as typeof fetch,
    );
    delete process.env.GEMINI_API_KEY;
    expect(r).toMatchObject({ ok: false, kind: "schema" });
    if (!r.ok) expect(r.message).toContain("skills.0.techniqueId");
  });
});

describe("sequence ids", () => {
  it("SEQUENCE_ID is not a catalogue id", () => {
    expect(contentBundle.techniques.map((t) => t.id)).not.toContain(SEQUENCE_ID);
  });

  it("placeholder technique uses the phase labels", () => {
    expect(SEQUENCE_TECHNIQUE.id).toBe(SEQUENCE_ID);
    expect(SEQUENCE_TECHNIQUE.phases).toEqual(SEQUENCE_PHASES.map((p) => SEQUENCE_PHASE_LABELS[p]));
  });
});
