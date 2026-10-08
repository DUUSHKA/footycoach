import { describe, expect, it } from "vitest";
import type { Player, Pro, Technique } from "@/content/schema";
import { levelConfig } from "@/lib/engine/config/levels";
import { buildPrompt, SINGLE_SECTIONS, type PromptCtx } from "@/lib/engine/prompts/single";
import {
  previousSection,
  profileSection,
  proSection,
  roleSection,
} from "@/lib/engine/prompts/sections/context";
import { checklistSection, phasesSection } from "@/lib/engine/prompts/sections/scoring";
import { requiredSection, timestampSection } from "@/lib/engine/prompts/sections/output";
import { SingleResultSchema } from "@/lib/engine/result";
import type { Measurements } from "@/lib/measure/types";
import type { Profile } from "@/lib/store/types";

const technique = (category: Technique["category"] = "shooting"): Technique => ({
  id: "power_shot",
  name: "Power shot",
  emoji: "x",
  category,
  difficulty: "Intermediate",
  phases: ["Run-up", "Plant foot", "Lace contact"],
  checklist: ["Plant foot beside ball?", "Locked ankle?", "Head over ball?"],
  filmingTips: ["Side-on"],
});

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: "p",
  userId: "local",
  schemaVersion: 1,
  name: "Sam",
  age: 24,
  heightCm: 180,
  weightKg: 75,
  foot: "right",
  level: "intermediate",
  position: "Winger",
  units: "metric",
  proGender: "all",
  ...over,
});

const pro: Pro = {
  id: "messi_curl",
  playerId: "messi",
  techniqueId: "power_shot",
  emoji: "x",
  style: "Curling finesse",
  color: "#112233",
  description: "d",
  cues: ["cue one", "cue two", "cue three", "cue four", "cue five", "cue six"],
  mechanics: { bodyLean: "lean", hipRotation: "hips", armPosition: "arms", headPosition: "head" },
};
const proPlayer: Player = { id: "messi", name: "Lionel Messi", short: "Messi", gender: "m" };

const measurements = (over: Partial<Measurements> = {}): Measurements => ({
  actionTimeSec: 1.4,
  torsoLeanSetup: 5,
  torsoLeanAction: 12,
  torsoLeanFollow: 20,
  leftKneeAction: 150,
  rightKneeAction: 120,
  twistAction: 33,
  armSpreadAction: 1.3,
  headTiltAction: 8,
  framesTracked: 10,
  framesTotal: 12,
  ...over,
});

const ctx = (over: Partial<PromptCtx> = {}): PromptCtx => ({
  technique: technique(),
  profile: profile(),
  level: "intermediate",
  pro,
  proPlayer,
  previous: { score: 68, createdAt: "2026-10-01", nextStep: "Lock your ankle", count: 3 },
  slowMoFactor: null,
  measurements: measurements(),
  videoProcessing: "fixedFps",
  ...over,
});

describe("profileSection", () => {
  it("mirrors cues only for left-footed players", () => {
    expect(profileSection(ctx({ profile: profile({ foot: "left" }) }))).toContain("mirror all cues");
    expect(profileSection(ctx({ profile: profile({ foot: "right" }) }))).not.toContain("mirror");
    expect(profileSection(ctx({ profile: profile({ foot: "both" }) }))).not.toContain("mirror");
  });
  it("is null without a profile", () => {
    expect(profileSection(ctx({ profile: undefined }))).toBeNull();
  });
  it("shows metric and imperial units", () => {
    expect(profileSection(ctx())).toContain("180 cm");
    expect(profileSection(ctx())).toContain("75 kg");
    const imp = profileSection(ctx({ profile: profile({ units: "imperial" }) }));
    expect(imp).toContain(`5'11"`);
    expect(imp).toContain("165 lbs");
  });
  it("skips missing optional profile fields", () => {
    const text = profileSection(
      ctx({ profile: profile({ age: undefined, heightCm: undefined, weightKg: undefined, position: undefined }) }),
    );
    expect(text).not.toMatch(/Age|Height|Weight|Position/);
  });
});

describe("previousSection", () => {
  it("is null without a previous session", () => {
    expect(previousSection(ctx({ previous: undefined }))).toBeNull();
  });
  it("includes score, date, next step and count", () => {
    const t = previousSection(ctx()) as string;
    expect(t).toContain("68/100");
    expect(t).toContain("2026-10-01");
    expect(t).toContain("Lock your ankle");
    expect(t).toContain("3");
  });
});

describe("roleSection", () => {
  it("mentions the slow-motion factor", () => {
    expect(roleSection(ctx({ slowMoFactor: 4 }))).toContain("4x");
    expect(roleSection(ctx({ slowMoFactor: null }))).not.toContain("SLOW MOTION");
  });
  it("omits measured mechanics when measurements are null", () => {
    expect(roleSection(ctx({ measurements: null }))).not.toContain("Measured body mechanics");
    expect(roleSection(ctx())).toContain("Measured body mechanics");
    expect(roleSection(ctx())).toContain("trust them over visual impressions");
  });
  it("omits the line of a null metric", () => {
    const t = roleSection(ctx({ measurements: measurements({ leftKneeAction: null, headTiltAction: null }) }));
    expect(t).not.toContain("Left knee");
    expect(t).not.toContain("Head tilt");
    expect(t).toContain("Right knee");
    expect(t).not.toMatch(/null|NaN/);
  });
});

describe("proSection", () => {
  it("lists name, style, all six cues and mechanics", () => {
    const t = proSection(ctx()) as string;
    expect(t).toContain("Lionel Messi");
    expect(t).toContain("Curling finesse");
    for (const c of pro.cues) expect(t).toContain(c);
    expect(t).toContain('"bodyLean":"lean"');
  });
  it("is null without a pro", () => {
    expect(proSection(ctx({ pro: undefined, proPlayer: undefined }))).toBeNull();
  });
});

describe("technique sections", () => {
  it("checklist and phases list every item", () => {
    const t = technique();
    const c = checklistSection(ctx()) as string;
    t.checklist.forEach((item, i) => expect(c).toContain(`${i + 1}. ${item}`));
    const p = phasesSection(ctx()) as string;
    for (const ph of t.phases) expect(p).toContain(ph);
  });
  it("space awareness only for dribbling", () => {
    expect(requiredSection(ctx({ technique: technique("dribbling") }))).toContain("spaceAwareness");
    expect(requiredSection(ctx({ technique: technique("shooting") }))).not.toContain("spaceAwareness");
  });
  it("level section includes the anchor text", () => {
    const text = buildPrompt(SINGLE_SECTIONS, ctx({ level: "elite" }));
    expect(text).toContain(levelConfig("elite").anchor);
    expect(text).toContain(levelConfig("elite").expectation);
  });
});

describe("required fields and confidence", () => {
  it("names every result schema field", () => {
    const text = requiredSection(ctx({ technique: technique("dribbling") }));
    const keys = Object.keys(SingleResultSchema.shape);
    for (const k of keys) expect(text).toContain(k);
    expect(text).toContain("timestamp");
    expect(text).toContain("m:ss");
  });
  it("asks for decisecond timestamps on contactAt, improvements and replayCues", () => {
    const text = requiredSection(ctx());
    const line = (field: string) => text.split("\n").find((l) => l.startsWith(`- ${field}`)) ?? "";
    expect(line("contactAt")).toContain('"m:ss.s", e.g. "0:02.4"');
    expect(line("improvements")).toContain('"m:ss.s"');
    expect(line("replayCues")).toContain('"m:ss.s"');
    expect(text).not.toMatch(/"m:ss"/);
    expect(timestampSection(ctx())).toContain('"at 0:02.4"');
  });
  it("carries the confidence rubric", () => {
    const text = requiredSection(ctx());
    expect(text).toContain("80-100 = clear view of body AND ball");
    expect(text).toContain("below 40");
    expect(text).toContain("Do NOT default to high confidence");
  });
});

describe("timestampSection", () => {
  it("asks the model to locate contact itself in agentic mode only", () => {
    expect(timestampSection(ctx({ videoProcessing: "agentic" }))).toContain("scan the whole clip yourself");
    expect(timestampSection(ctx({ videoProcessing: "fixedFps" }))).not.toContain("scan the whole clip");
  });
});

describe("buildPrompt", () => {
  it("has thirteen sections in order and skips nulls", () => {
    expect(SINGLE_SECTIONS).toHaveLength(13);
    const text = buildPrompt(SINGLE_SECTIONS, ctx({ profile: undefined, previous: undefined, pro: undefined }));
    expect(text).not.toContain("PLAYER PROFILE");
    expect(text).not.toContain("PREVIOUS SESSION");
    expect(text).not.toContain("PRO REFERENCE");
    expect(text.indexOf("PLAYER LEVEL")).toBeLessThan(text.indexOf("SCORING SCALE"));
    expect(text.indexOf("PHASES TO SCORE")).toBeLessThan(text.indexOf("REQUIRED FIELDS"));
  });
  it("never contains undefined or null", () => {
    for (const c of [
      ctx(),
      ctx({ profile: undefined, previous: undefined, pro: undefined, measurements: null }),
      ctx({ previous: { score: 50, createdAt: "d", count: 1 }, level: "bogus" }),
      ctx({ measurements: measurements({ torsoLeanSetup: null, armSpreadAction: null }) }),
    ]) {
      const text = buildPrompt(SINGLE_SECTIONS, c);
      expect(text).not.toMatch(/undefined|null|NaN/);
    }
  });
});
