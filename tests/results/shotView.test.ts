import { describe, expect, it } from "vitest";
import type { StoredShotResult } from "@/lib/engine/shot/result";
import { buildShotMarkers, correct, formatClock, toShotView } from "@/lib/results/shotView";
import { keeperOutcomes } from "@/lib/shot/keeper";
import { shotSpeed } from "@/lib/shot/speed";
import { SHOT_ID } from "@/lib/shot/ids";
import type { AnalysisRecord } from "@/lib/store/types";
import { shot, shotOk, shotRefilm } from "./fixtures";

const record = (result: unknown, over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: "r1",
  userId: "local",
  schemaVersion: 1,
  mode: "shot",
  techniqueId: SHOT_ID,
  level: "intermediate",
  result,
  createdAt: "2026-10-14T10:00:00.000Z",
  ...over,
});

const VERDICT_LABELS = { goal: "Goal", likely_goal: "Likely goal", close: "Close call", likely_save: "Likely save", save: "Saved", miss: "Missed" };

describe("toShotView", () => {
  it("maps every field", () => {
    const v = toShotView(record(shotOk({ penalty: undefined })))!;
    expect(v).toMatchObject({
      status: "ok",
      techniqueId: SHOT_ID,
      modeLabel: "Open play",
      distanceLabel: "18 yd · 16 m",
      shotType: "Set up",
      zone: "TR",
      contactTime: "0:02.1",
      arrivalTime: "0:02.7",
      original: { zone: "TR", contactTime: "0:02.1", arrivalTime: "0:02.7" },
      corrected: false,
      zoneEvidence: "Seen from the net moving",
      speed: { text: "62 mph · 99 km/h", source: "Measured" },
      quality: 74,
      confidence: 81,
      confidenceReason: "Goal and ball in frame throughout",
      summary: "A well-struck shot into the top corner.",
      tips: ["Lock the ankle", "Strike through the middle of the ball"],
      toNextLevel: "Add more dip by striking higher on the ball.",
    });
    expect(v.speed.flag).toBeUndefined();
    expect(v.speed.hint).toBeUndefined();
    expect(v.refilm).toBeUndefined();
    expect(v.extras).toBeUndefined();
    expect(v.technique).toEqual([
      { label: "Approach", text: "Angled run-up of four steps" },
      { label: "Plant foot", text: "Plant foot beside the ball" },
      { label: "Contact", text: "Struck with the instep" },
      { label: "Follow-through", text: "Landed on the kicking foot" },
      { label: "Body shape", text: "Leaned slightly over the ball" },
    ]);
    expect(v.flight).toEqual([
      { label: "Trajectory", text: "Curling left" },
      { label: "Curl", text: "Moderate" },
      { label: "Power", text: "8/10" },
    ]);
    const speed = shotSpeed({ distanceM: 16.5, contactTime: "0:02.1", arrivalTime: "0:02.7", slowMoFactor: null, power: 8 });
    const expected = keeperOutcomes({ zone: "TR", speedMps: speed.mps, distanceM: 16.5, mode: "openplay" });
    expect(v.keepers).toEqual(expected.map((k) => ({ ...k, verdictLabel: VERDICT_LABELS[k.verdict] })));
    expect(v.keepers.map((k) => k.label)).toEqual(["Sunday league", "Amateur", "Semi-pro", "Professional", "World class", "Elite keeper"]);
  });

  it("maps penalty and free-kick extras", () => {
    const pen = toShotView(record(shotOk({ mode: "penalty", distanceM: 11, penalty: { style: "driven_low", composure: 70, note: "Calm run-up" } })))!;
    expect(pen.modeLabel).toBe("Penalty");
    expect(pen.distanceLabel).toBe("12 yd · 11 m");
    expect(pen.extras).toEqual({
      title: "Penalty",
      rows: [
        { label: "Style", text: "Driven low" },
        { label: "Composure", text: "70" },
      ],
      note: "Calm run-up",
    });
    const fk = toShotView(record(shotOk({ mode: "freekick", freeKick: { wallClearance: "hit_wall", dip: "slight", note: "Too low" } })))!;
    expect(fk.modeLabel).toBe("Free kick");
    expect(fk.extras).toEqual({
      title: "Free kick",
      rows: [
        { label: "Wall", text: "Hit wall" },
        { label: "Dip", text: "Slight" },
      ],
      note: "Too low",
    });
  });

  it("estimates from power with a hint only when no distance was given", () => {
    const v = toShotView(record(shotOk({ distanceM: null })))!;
    expect(v.distanceLabel).toBe("Distance not given");
    expect(v.speed).toEqual({ text: "77 mph · 124 km/h", source: "Estimated from power", hint: "Add the distance for a measured speed" });
    const bad = toShotView(record(shotOk({ arrivalTime: "later" })))!;
    expect(bad.speed.source).toBe("Estimated from power");
    expect(bad.speed.hint).toBeUndefined();
  });

  it("caps a fast measured speed with the flag", () => {
    const v = toShotView(record(shotOk({ arrivalTime: "0:02.4" })))!;
    expect(v.speed).toEqual({ text: "90 mph · 145 km/h", source: "Measured", flag: "Check the contact and arrival times." });
  });

  it("applies the slow-motion factor", () => {
    // 2.4 s of slow motion at 4x is a 0.6 s flight.
    const v = toShotView(record(shotOk({ arrivalTime: "0:04.5", slowMoFactor: 4 })))!;
    expect(v.speed.text).toBe("62 mph · 99 km/h");
  });

  it("lets corrections override the model values and keeps the originals", () => {
    const corrected = shotOk({ corrections: { zone: "MC", contactTime: "0:02.2", arrivalTime: "0:03.0" } });
    const v = toShotView(record(corrected))!;
    expect(v).toMatchObject({
      zone: "MC",
      contactTime: "0:02.2",
      arrivalTime: "0:03.0",
      original: { zone: "TR", contactTime: "0:02.1", arrivalTime: "0:02.7" },
      corrected: true,
    });
    const speed = shotSpeed({ distanceM: 16.5, contactTime: "0:02.2", arrivalTime: "0:03.0", slowMoFactor: null, power: 8 });
    expect(speed.source).toBe("measured");
    expect(v.keepers.map((k) => k.goalChance)).toEqual(
      keeperOutcomes({ zone: "MC", speedMps: speed.mps, distanceM: 16.5, mode: "openplay" }).map((k) => k.goalChance),
    );
  });

  it("falls back to the estimate when a corrected arrival is before the contact", () => {
    const v = toShotView(record(shotOk({ corrections: { arrivalTime: "0:01.0" } })))!;
    expect(v.speed.source).toBe("Estimated from power");
    expect(v.speed.text).toBe("77 mph · 124 km/h");
    expect(v.keepers.every((k) => k.goalChance >= 3 && k.goalChance <= 97)).toBe(true);
  });

  it("gives every keeper a miss for a missed zone", () => {
    const v = toShotView(record(shotOk({ corrections: { zone: "miss_high" } })))!;
    expect(v.keepers.every((k) => k.goalChance === 0 && k.verdictLabel === "Missed")).toBe(true);
  });

  it("shows the refilm reason and tips", () => {
    const v = toShotView(record(shotRefilm()))!;
    expect(v.status).toBe("refilm");
    expect(v.refilm).toEqual({
      reason: "The ball couldn't be followed to the goal. Film again with the whole goal in frame.",
      filmingTips: ["Film from behind the shooter, slightly to one side, with the whole goal in frame."],
    });
  });

  it("returns null for other modes, legacy records and bad results", () => {
    expect(toShotView(record(shotOk(), { mode: "single" }))).toBeNull();
    expect(toShotView(record(shotOk(), { legacy: true }))).toBeNull();
    expect(toShotView(record({ status: "error", message: "x" }))).toBeNull();
    expect(toShotView(record({ status: "ok", result: { zone: "TR" } }))).toBeNull();
    expect(toShotView(record(null))).toBeNull();
  });
});

describe("correct", () => {
  const ok = shotOk();
  const inner = (o: unknown) => (o as { result: StoredShotResult }).result;

  it("stores a correction and leaves the model values alone", () => {
    const next = correct(ok, { zone: "BL" });
    expect(inner(next).corrections).toEqual({ zone: "BL" });
    expect(inner(next).zone).toBe("TR");
    expect(inner(ok).corrections).toBeUndefined();
    const both = correct(next, { contactTime: "0:02.3" });
    expect(inner(both).corrections).toEqual({ zone: "BL", contactTime: "0:02.3" });
  });

  it("drops a correction equal to the model value", () => {
    const next = correct(correct(ok, { zone: "BL" }), { zone: "TR" });
    expect(inner(next).corrections).toBeUndefined();
    expect(toShotView(record(next))!.corrected).toBe(false);
  });

  it("clears every correction on reset", () => {
    const next = correct(correct(ok, { zone: "BL", arrivalTime: "0:03.0" }), null);
    expect(inner(next).corrections).toBeUndefined();
    expect(toShotView(record(next))).toEqual(toShotView(record(ok)));
  });
});

describe("formatClock", () => {
  it("formats seconds as m:ss.s and carries rounding into the minute", () => {
    expect(formatClock(2.34)).toBe("0:02.3");
    expect(formatClock(0)).toBe("0:00.0");
    expect(formatClock(59.96)).toBe("1:00.0");
    expect(formatClock(75.25)).toBe("1:15.3");
  });
});

describe("buildShotMarkers", () => {
  it("marks contact and arrival when the times fit the clip", () => {
    const v = toShotView(record(shotOk()))!;
    expect(buildShotMarkers(v, 9)).toEqual([
      { id: "contact", timeSec: 2.1, label: "Contact", kind: "contact" },
      { id: "arrival", timeSec: 2.7, label: "Arrival", kind: "contact" },
    ]);
    expect(buildShotMarkers(v, 2.5).map((m) => m.id)).toEqual(["contact"]);
    const bad = toShotView(record(shotOk({ contactTime: "soon" })))!;
    expect(buildShotMarkers(bad, 9).map((m) => m.id)).toEqual(["arrival"]);
  });
});
