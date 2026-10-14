import { describe, expect, it } from "vitest";
import { recentShots } from "@/lib/progress/shots";
import { toShotView } from "@/lib/results/shotView";
import { SHOT_ID } from "@/lib/shot/ids";
import type { AnalysisRecord } from "@/lib/store/types";
import { shotOk, shotRefilm } from "../results/fixtures";

let n = 0;
const day = (d: number) => new Date(2026, 9, d).toISOString();
const shotRec = (over: Partial<AnalysisRecord> = {}): AnalysisRecord => ({
  id: `h${n++}`,
  userId: "local",
  schemaVersion: 1,
  mode: "shot",
  techniqueId: SHOT_ID,
  level: "intermediate",
  result: shotOk(),
  createdAt: day(10),
  ...over,
});
const semipro = (rec: AnalysisRecord) => toShotView(rec)!.keepers.find((k) => k.levelId === "semipro")!.goalChance;

describe("recentShots", () => {
  it("maps a record to the same values the results page shows", () => {
    const rec = shotRec({ id: "a" });
    expect(recentShots([rec])).toEqual([
      {
        id: "a",
        createdAt: day(10),
        status: "ok",
        mode: "openplay",
        zone: "TR",
        mph: 62,
        source: "Measured",
        goalChanceSemiPro: semipro(rec),
      },
    ]);
    expect(toShotView(rec)!.speed.text.startsWith("62 mph")).toBe(true);
  });

  it("uses the corrections when present", () => {
    const rec = shotRec({ result: shotOk({ corrections: { zone: "MC", arrivalTime: "0:02.9" } }) });
    const [e] = recentShots([rec]);
    expect(e.zone).toBe("MC");
    expect(e.mph).toBe(46);
    expect(e.goalChanceSemiPro).toBe(semipro(rec));
    expect(e.goalChanceSemiPro).not.toBe(recentShots([shotRec()])[0].goalChanceSemiPro);
  });

  it("keeps refilm outcomes and shows an estimated speed without a distance", () => {
    const e = recentShots([shotRec({ result: shotRefilm() }), shotRec({ result: shotOk({ distanceM: null }) })]);
    expect(e).toHaveLength(2);
    expect(e.map((x) => x.source)).toContain("Estimated from power");
    expect(e.map((x) => x.status)).toEqual(["refilm", "ok"]);
  });

  it("orders newest first", () => {
    const old = shotRec({ id: "old", createdAt: day(5) });
    const fresh = shotRec({ id: "new", createdAt: day(9) });
    expect(recentShots([old, fresh]).map((s) => s.id)).toEqual(["new", "old"]);
  });

  it("caps at n, default 10", () => {
    const many = Array.from({ length: 12 }, (_, i) => shotRec({ createdAt: day(i + 1) }));
    expect(recentShots(many)).toHaveLength(10);
    expect(recentShots(many, 3).map((s) => s.createdAt)).toEqual([day(12), day(11), day(10)]);
  });

  it("ignores other modes, legacy, errors and malformed results", () => {
    const junk = [
      shotRec({ mode: "single" }),
      shotRec({ mode: "sequence" }),
      shotRec({ legacy: true }),
      shotRec({ result: { status: "error", message: "x" } }),
      shotRec({ result: null }),
      shotRec({ result: { status: "ok", result: { zone: "nowhere" } } }),
    ];
    expect(recentShots(junk)).toEqual([]);
  });
});
