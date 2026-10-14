import { describe, expect, it } from "vitest";
import { SHOT_MODE, type RunExtras } from "@/lib/engine/modes";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { shotPostProcess } from "@/lib/engine/shot/postprocess";
import type { ShotResult, StoredShotResult } from "@/lib/engine/shot/result";
import { SHOT_ID } from "@/lib/shot/ids";
import { shotFilmingTips } from "@/lib/shot/tips";

const raw = (over: Partial<ShotResult> = {}): ShotResult => ({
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
    approach: "a",
    plantFoot: "p",
    contact: "c",
    followThrough: "f",
    bodyShape: "b",
  },
  shotQuality: 74,
  summary: "s",
  tips: ["t"],
  toNextLevel: "n",
  confidenceScore: 80,
  confidenceReason: "clear",
  ...over,
});

const ctx = { techniqueId: SHOT_ID, level: "beginner" };

const ALL_MODES = [
  "Film from behind the shooter, slightly to one side, with the whole goal in frame.",
  "Keep the camera still; a tripod or a friend helps.",
  "Slow motion makes the speed much more accurate.",
  "Make sure the ball can be seen from the kick until it reaches the goal.",
];
const BALL_REASON = "The ball couldn't be followed to the goal. Film again with the whole goal in frame.";

const extras = (over: Partial<RunExtras> = {}): RunExtras => ({
  proScores: null,
  matchedProId: undefined,
  measurements: null,
  slowMoFactor: 4,
  shot: { mode: "penalty", distanceM: 11 },
  ...over,
});

describe("shotFilmingTips", () => {
  it("has the four all-mode tips plus the mode tip", () => {
    expect(shotFilmingTips("openplay")).toEqual(ALL_MODES);
    expect(shotFilmingTips("penalty")).toEqual([...ALL_MODES, "Stand 2–3 m behind the penalty spot, slightly to one side."]);
    expect(shotFilmingTips("freekick")).toEqual([...ALL_MODES, "Include the wall if you use one."]);
    expect(shotFilmingTips()).toEqual(ALL_MODES);
  });
});

describe("shotPostProcess", () => {
  it("refilms below 50 confidence with the model reason and the shot tips", () => {
    const o = shotPostProcess(raw({ confidenceScore: 49, confidenceReason: "blurry" }), ctx);
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe("blurry");
    expect(o.filmingTips).toEqual(ALL_MODES);
  });

  it("refilms with the exact reason when the ball can't be followed", () => {
    const o = shotPostProcess(raw({ ballVisible: false }), ctx);
    expect(o.status).toBe("refilm");
    if (o.status !== "refilm") return;
    expect(o.reason).toBe(BALL_REASON);
    expect(o.filmingTips).toEqual(ALL_MODES);
  });

  it("is ok at exactly 50 with a visible ball, with no score change", () => {
    const o = shotPostProcess(raw({ confidenceScore: 50, shotQuality: 60 }), ctx);
    expect(o.status).toBe("ok");
    if (o.status !== "ok") return;
    expect(o.result.shotQuality).toBe(60);
    expect(o.result.zone).toBe("TR");
  });
});

describe("SHOT_MODE.attach", () => {
  const run = (r: ShotResult, e: RunExtras): AnalysisOutcome<StoredShotResult> => {
    const o = SHOT_MODE.postProcess(r, ctx);
    SHOT_MODE.attach?.(o, e);
    return o;
  };

  it("puts mode, distanceM and slowMoFactor on an ok outcome", () => {
    const o = run(raw(), extras());
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.mode).toBe("penalty");
    expect(o.result.distanceM).toBe(11);
    expect(o.result.slowMoFactor).toBe(4);
  });

  it("keeps a null distance and a null slow-mo factor", () => {
    const o = run(raw(), extras({ slowMoFactor: null, shot: { mode: "openplay", distanceM: null } }));
    if (o.status !== "ok") throw new Error("expected ok");
    expect(o.result.mode).toBe("openplay");
    expect(o.result.distanceM).toBeNull();
    expect(o.result.slowMoFactor).toBeNull();
  });

  it("puts the fields on a refilm outcome and adds the mode's filming tip", () => {
    const o = run(raw({ ballVisible: false }), extras({ shot: { mode: "freekick", distanceM: 22.9 } }));
    if (o.status !== "refilm") throw new Error("expected refilm");
    expect(o.result.mode).toBe("freekick");
    expect(o.result.distanceM).toBe(22.9);
    expect(o.result.slowMoFactor).toBe(4);
    expect(o.filmingTips).toEqual([...ALL_MODES, "Include the wall if you use one."]);
    expect(o.reason).toBe(BALL_REASON);
  });

  it("ignores error outcomes", () => {
    const o: AnalysisOutcome<StoredShotResult> = { status: "error", message: "x" };
    SHOT_MODE.attach?.(o, extras());
    expect(o).toEqual({ status: "error", message: "x" });
  });
});
