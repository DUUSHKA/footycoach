import { describe, expect, it } from "vitest";
import { DiagramSchema, diagramSystemPrompt, diagramUserText } from "@/lib/engine/chat/diagram";
import { getPros } from "@/content";

const labels = ["Plant foot", "Hip position", "Contact point", "Follow-through", "Body shape", "Head position"] as const;
const cp = (label: (typeof labels)[number]) => ({ label, proTechnique: "p", playerFocus: "f", phase: "Contact", score: 50 });
const good = { title: "t", checkpoints: labels.map(cp), keyDifference: "k", visualCue: "v" };

describe("DiagramSchema", () => {
  it("accepts six checkpoints", () => {
    expect(DiagramSchema.safeParse(good).success).toBe(true);
  });
  it("rejects five checkpoints, unknown labels and out-of-range scores", () => {
    expect(DiagramSchema.safeParse({ ...good, checkpoints: good.checkpoints.slice(0, 5) }).success).toBe(false);
    expect(
      DiagramSchema.safeParse({ ...good, checkpoints: [...good.checkpoints.slice(0, 5), { ...cp("Head position"), label: "Elbow" }] }).success,
    ).toBe(false);
    expect(
      DiagramSchema.safeParse({ ...good, checkpoints: [...good.checkpoints.slice(0, 5), { ...cp("Head position"), score: 101 }] }).success,
    ).toBe(false);
  });
});

describe("diagram prompt", () => {
  const pro = getPros("inside_foot_curl", "all").pros[0];
  const input = { techniqueId: "inside_foot_curl", proId: pro.id, phaseScores: { Approach: 80, Contact: 61 } };
  it("includes pro mechanics, the first four cues, weak phases and all scores", () => {
    const text = diagramUserText(input)!;
    expect(text).toContain(pro.mechanics.bodyLean);
    expect(text).toContain(pro.mechanics.hipRotation);
    for (const c of pro.cues.slice(0, 4)) expect(text).toContain(c);
    expect(text).not.toContain(pro.cues[5]);
    expect(text).toContain("Weak phases: Contact (61)");
    expect(text).toContain("Approach");
    for (const l of labels) expect(text + diagramSystemPrompt()).toContain(l);
    expect(diagramSystemPrompt()).toContain("score 50");
  });
  it("returns null for unknown technique or pro", () => {
    expect(diagramUserText({ ...input, proId: "nope" })).toBeNull();
    expect(diagramUserText({ ...input, techniqueId: "nope" })).toBeNull();
  });
});
