import { describe, expect, it } from "vitest";
import { coachSystemPrompt } from "@/lib/engine/chat/coachPrompt";
import { consistency, profile, single } from "./coach-fixtures";

describe("coachSystemPrompt single", () => {
  const p = coachSystemPrompt({ techniqueId: "inside_foot_curl", mode: "single", outcome: single, profile });
  it("includes profile, score, summary, improvements and cues", () => {
    expect(p).toContain("Sam");
    expect(p).toContain("intermediate");
    expect(p).toContain("Winger");
    expect(p).toContain("73");
    expect(p).toContain("A decent curl with a rushed contact.");
    expect(p).toContain("Contact: Foot opens too early → Keep ankle locked (at 0:02.4)");
    expect(p).toContain("0:01.8");
    expect(p).toContain("Plant foot too far");
  });
  it("includes the pro from server content and measured mechanics", () => {
    expect(p).toContain("Lionel Messi");
    expect(p).toContain("Low Roll into the Bottom Corner");
    expect(p).toContain("Target the BOTTOM far corner");
    expect(p).toContain("1.4 × shoulder width");
    expect(p).toContain("150°");
  });
  it("has the rules", () => {
    expect(p).toContain("Keep answers under 4 sentences unless a drill description is needed.");
    expect(p).toMatch(/no markdown/i);
  });
  it("never prints undefined or null when fields are absent", () => {
    const { matchedProId: _a, measurements: _b, proScores: _c, ...bare } = single;
    const q = coachSystemPrompt({ techniqueId: "inside_foot_curl", mode: "single", outcome: bare });
    expect(q).not.toMatch(/undefined|null/);
    expect(q).toContain("a player");
  });
});

describe("coachSystemPrompt null handling", () => {
  it("omits null-valued keys from JSON dumps and spaces levels", () => {
    const r = { ...single, timingAnalysis: { ...single.timingAnalysis, tip: null as unknown as string } };
    const q = coachSystemPrompt({ techniqueId: "inside_foot_curl", mode: "single", outcome: r, profile: { ...profile, level: "semi_pro" } });
    expect(q).not.toContain("null");
    expect(q).toContain("semi pro");
  });
});

describe("coachSystemPrompt consistency", () => {
  const p = coachSystemPrompt({ techniqueId: "inside_foot_curl", mode: "consistency", outcome: consistency, profile });
  it("includes reps and variance analysis", () => {
    expect(p).toContain("Fatigue shows by rep two.");
    expect(p).toContain("Rep 2");
    expect(p).toContain("Top fix: Body lean: Leans back on rep 2 → Chest over the ball");
    expect(p).toContain("0:05.0");
    expect(p).toContain("68");
    expect(p).toContain("70");
    expect(p).toContain("Sam");
    expect(p).toContain("under 4 sentences");
  });
});
