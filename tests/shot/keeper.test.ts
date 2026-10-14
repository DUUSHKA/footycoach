import { keeperOutcomes, KEEPER_LEVELS } from "@/lib/shot/keeper";
import { ZONES, MISSES, type Zone, type ShotMode } from "@/lib/shot/ids";
import { DEFAULT_DISTANCE_M, PENALTY_DISTANCE_M } from "@/lib/shot/keeperConfig";

const chances = (zone: Zone, speedMps: number, distanceM: number | null = 16.5, mode: ShotMode = "openplay") =>
  keeperOutcomes({ zone, speedMps, distanceM, mode }).map((o) => o.goalChance);

describe("KEEPER_LEVELS", () => {
  it("matches the plan table, in order", () => {
    expect(KEEPER_LEVELS).toEqual([
      { id: "sunday", label: "Sunday league", reactionMs: 600, diveReachM: 1.6, diveSpeedMps: 3.0 },
      { id: "amateur", label: "Amateur", reactionMs: 500, diveReachM: 2.0, diveSpeedMps: 3.6 },
      { id: "semipro", label: "Semi-pro", reactionMs: 430, diveReachM: 2.3, diveSpeedMps: 4.2 },
      { id: "professional", label: "Professional", reactionMs: 380, diveReachM: 2.5, diveSpeedMps: 4.8 },
      { id: "worldclass", label: "World class", reactionMs: 320, diveReachM: 2.7, diveSpeedMps: 5.3 },
      { id: "elite", label: "Elite keeper", reactionMs: 290, diveReachM: 3.0, diveSpeedMps: 5.6 },
    ]);
  });
});

describe("keeperOutcomes worked example: TL at 25 m/s from 16.5 m", () => {
  // flight = 16.5 / 25 = 0.66 s; TL reach needed = 3.4 m.
  // Out of reach when 3.4 > diveReach + 0.8:
  //   sunday 2.4, amateur 2.8, semipro 3.1, professional 3.3 -> all out of reach -> 97 "goal".
  //   worldclass 3.5, elite 3.8 -> in reach, use the logistic.
  // worldclass: needed = 0.32 + (3.4 - 0.8)/5.3 = 0.32 + 0.490566 = 0.810566
  //   margin = 0.66 - 0.810566 = -0.150566; /0.08 = -1.882075; exp = 0.152274
  //   chance = 100 / 1.152274 = 86.78 -> 87 -> "goal"
  // elite: needed = 0.29 + 2.6/5.6 = 0.29 + 0.464286 = 0.754286
  //   margin = 0.66 - 0.754286 = -0.094286; /0.08 = -1.178571; exp = 0.307727
  //   chance = 100 / 1.307727 = 76.47 -> 76 -> "likely_goal"
  it("gives the hand-computed chance and verdict for each level", () => {
    expect(keeperOutcomes({ zone: "TL", speedMps: 25, distanceM: 16.5, mode: "openplay" })).toEqual([
      { levelId: "sunday", label: "Sunday league", goalChance: 97, verdict: "goal" },
      { levelId: "amateur", label: "Amateur", goalChance: 97, verdict: "goal" },
      { levelId: "semipro", label: "Semi-pro", goalChance: 97, verdict: "goal" },
      { levelId: "professional", label: "Professional", goalChance: 97, verdict: "goal" },
      { levelId: "worldclass", label: "World class", goalChance: 87, verdict: "goal" },
      { levelId: "elite", label: "Elite keeper", goalChance: 76, verdict: "likely_goal" },
    ]);
  });

  it("defaults the distance to 16.5 m when unknown", () => {
    expect(chances("TL", 25, null)).toEqual([97, 97, 97, 97, 87, 76]);
  });
});

describe("keeperOutcomes formula steps", () => {
  it("adds no dive time when the reach is within 0.8 m (MC, sunday)", () => {
    // MC reach 0.3 -> max(0, 0.3 - 0.8) = 0; needed = 0.6
    // margin = 0.66 - 0.6 = 0.06; /0.08 = 0.75; exp = 2.117000
    // chance = 100 / 3.117000 = 32.08 -> 32 -> "likely_save"
    const sunday = keeperOutcomes({ zone: "MC", speedMps: 25, distanceM: 16.5, mode: "openplay" })[0];
    expect(sunday).toEqual({ levelId: "sunday", label: "Sunday league", goalChance: 32, verdict: "likely_save" });
  });

  it("scales reaction by 0.6 in penalty mode only", () => {
    // MC at 25 m/s from 11 m: flight = 0.44 s; sunday needed = 0.6 (open play) or 0.36 (penalty).
    // open play: margin = 0.44 - 0.6 = -0.16; /0.08 = -2; chance = 100 / (1 + e^-2) = 88.08 -> 88
    // penalty:   margin = 0.44 - 0.36 = 0.08; /0.08 = 1;  chance = 100 / (1 + e^1)  = 26.89 -> 27
    expect(chances("MC", 25, 11, "openplay")[0]).toBe(88);
    expect(chances("MC", 25, 11, "penalty")[0]).toBe(27);
    expect(chances("MC", 25, 11, "freekick")[0]).toBe(88);
  });

  it("gives 97 when the zone is out of reach at any speed", () => {
    // TL reach 3.4 > sunday 1.6 + 0.8 = 2.4, even at 1 m/s (flight 16.5 s).
    expect(chances("TL", 1)[0]).toBe(97);
    // ML reach 2.9 > amateur 2.0 + 0.8 = 2.8 -> out of reach.
    expect(chances("ML", 1)[1]).toBe(97);
    // ML reach 2.9 <= professional 2.5 + 0.8 = 3.3 -> in reach; a 1 m/s ball is saved (clamped 3).
    expect(chances("ML", 1)[3]).toBe(3);
  });

  it("clamps the chance to 3-97", () => {
    // MC sunday at 100 m/s: flight 0.165; margin = 0.165 - 0.6 = -0.435; /0.08 = -5.4375
    //   chance = 100 / (1 + 0.004354) = 99.57 -> 100 -> clamped to 97
    expect(chances("MC", 100)[0]).toBe(97);
    // MC sunday at 5 m/s: flight 3.3; margin = 2.7; /0.08 = 33.75 -> chance ~ 0 -> clamped to 3 -> "save"
    const slow = keeperOutcomes({ zone: "MC", speedMps: 5, distanceM: 16.5, mode: "openplay" })[0];
    expect(slow.goalChance).toBe(3);
    expect(slow.verdict).toBe("save");
  });

  it("gives 0 and miss for every level on a miss", () => {
    for (const zone of MISSES) {
      const out = keeperOutcomes({ zone, speedMps: 30, distanceM: 16.5, mode: "openplay" });
      expect(out).toHaveLength(6);
      for (const o of out) {
        expect(o.goalChance).toBe(0);
        expect(o.verdict).toBe("miss");
      }
    }
  });

  it("maps band edges to verdicts", () => {
    // Find a speed for each band at MC/sunday and check the verdict matches its band.
    const band = (c: number) =>
      c >= 80 ? "goal" : c >= 60 ? "likely_goal" : c >= 40 ? "close" : c >= 20 ? "likely_save" : "save";
    const seen = new Set<string>();
    for (let s = 5; s <= 100; s += 0.25) {
      const o = keeperOutcomes({ zone: "MC", speedMps: s, distanceM: 16.5, mode: "openplay" })[0];
      expect(o.verdict).toBe(band(o.goalChance));
      seen.add(o.verdict);
    }
    expect([...seen].sort()).toEqual(["close", "goal", "likely_goal", "likely_save", "save"]);
  });
});

describe("keeperOutcomes monotonicity", () => {
  const speeds = [8, 12, 16, 20, 24, 28, 32, 36, 40];
  it("never rises with keeper level", () => {
    for (const zone of ZONES)
      for (const s of speeds) {
        const c = chances(zone, s);
        for (let i = 1; i < c.length; i++) expect(c[i]).toBeLessThanOrEqual(c[i - 1]);
      }
  });
  it("never falls with speed", () => {
    for (const zone of ZONES)
      for (let li = 0; li < KEEPER_LEVELS.length; li++) {
        const c = speeds.map((s) => chances(zone, s)[li]);
        for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
      }
  });
});

describe("keeperOutcomes default distance", () => {
  it("uses the penalty spot (11 m) for a penalty with no distance", () => {
    expect(PENALTY_DISTANCE_M).toBe(11);
    expect(chances("ML", 20, null, "penalty")).toEqual(chances("ML", 20, 11, "penalty"));
    expect(chances("ML", 20, null, "penalty")).not.toEqual(chances("ML", 20, 16.5, "penalty"));
  });

  it("uses 16.5 m for other modes with no distance", () => {
    expect(chances("ML", 20, null, "openplay")).toEqual(chances("ML", 20, DEFAULT_DISTANCE_M, "openplay"));
    expect(chances("ML", 20, null, "freekick")).toEqual(chances("ML", 20, DEFAULT_DISTANCE_M, "freekick"));
  });

  it("uses a given distance as-is for a penalty", () => {
    expect(chances("ML", 20, 16.5, "penalty")).not.toEqual(chances("ML", 20, 11, "penalty"));
  });
});
