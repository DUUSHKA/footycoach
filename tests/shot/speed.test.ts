import { shotSpeed } from "@/lib/shot/speed";
import { SPEED_CAP_FLAG } from "@/lib/shot/keeperConfig";

const base = { distanceM: 16.5, contactTime: "0:01.0", arrivalTime: "0:01.6", slowMoFactor: null, power: 5 };

describe("shotSpeed", () => {
  it("measures when distance, both times and flight all hold", () => {
    // flight = 1.6 - 1.0 = 0.6 s; mps = 16.5 / 0.6 = 27.5
    // mph = 27.5 x 2.2369363 = 61.5157; kph = 27.5 x 3.6 = 99
    const r = shotSpeed(base);
    expect(r.source).toBe("measured");
    expect(r.mps).toBeCloseTo(27.5, 6);
    expect(r.mph).toBeCloseTo(61.5157, 3);
    expect(r.kph).toBeCloseTo(99, 6);
    expect(r.capped).toBe(false);
  });

  it("divides the flight by the slow-motion factor", () => {
    // raw flight 3.4 - 1.0 = 2.4 s; / 4 = 0.6 s -> 16.5 / 0.6 = 27.5 m/s
    const r = shotSpeed({ ...base, arrivalTime: "0:03.4", slowMoFactor: 4 });
    expect(r.source).toBe("measured");
    expect(r.mps).toBeCloseTo(27.5, 6);
  });

  // estimated: mph = 25 + 5 x 6.5 = 57.5; mps = 57.5 / 2.2369363 = 25.7048; kph = 25.7048 x 3.6 = 92.537
  const expectEstimated = (r: ReturnType<typeof shotSpeed>) => {
    expect(r.source).toBe("estimated");
    expect(r.mph).toBeCloseTo(57.5, 6);
    expect(r.mps).toBeCloseTo(25.7048, 3);
    expect(r.kph).toBeCloseTo(92.537, 2);
    expect(r.capped).toBe(false);
  };

  it("estimates from power when the distance is missing", () => {
    expectEstimated(shotSpeed({ ...base, distanceM: null }));
  });

  it("estimates when a time does not parse", () => {
    expectEstimated(shotSpeed({ ...base, contactTime: "soon" }));
    expectEstimated(shotSpeed({ ...base, arrivalTime: "" }));
  });

  it("estimates when the flight is outside 0.15-3 s", () => {
    expectEstimated(shotSpeed({ ...base, arrivalTime: "0:01.1" })); // 0.1 s
    expectEstimated(shotSpeed({ ...base, arrivalTime: "0:04.5" })); // 3.5 s
    expectEstimated(shotSpeed({ ...base, arrivalTime: "0:00.5" })); // negative
    // 0.4 s raw / 4 = 0.1 s -> too short after correction
    expectEstimated(shotSpeed({ ...base, arrivalTime: "0:01.4", slowMoFactor: 4 }));
    // 4.0 s raw would be too long, but / 4 = 1.0 s -> measured
    expect(shotSpeed({ ...base, arrivalTime: "0:05.0", slowMoFactor: 4 }).source).toBe("measured");
  });

  it("accepts the flight bounds 0.15 s and 3 s", () => {
    // 0.3 s raw / 2 = 0.15 s; 4.0 - 1.0 = 3 s exactly
    expect(shotSpeed({ ...base, contactTime: "1.0", arrivalTime: "1.3", slowMoFactor: 2 }).source).toBe("measured");
    expect(shotSpeed({ ...base, arrivalTime: "0:04.0" }).source).toBe("measured");
  });

  it("caps a measured speed above 90 mph and flags it", () => {
    // flight 0.2 s -> 82.5 m/s = 184.5 mph -> capped: 90 mph = 90 / 2.2369363 = 40.2336 m/s; x 3.6 = 144.841 km/h
    const r = shotSpeed({ ...base, arrivalTime: "0:01.2" });
    expect(r.source).toBe("measured");
    expect(r.capped).toBe(true);
    expect(r.mph).toBe(90);
    expect(r.mps).toBeCloseTo(40.2336, 4);
    expect(r.kph).toBeCloseTo(144.841, 3);
    expect(SPEED_CAP_FLAG).toBe("Check the contact and arrival times.");
  });

  it("converts mph and km/h from m/s", () => {
    // flight 0.5 s -> 33 m/s; mph = 33 x 2.2369363 = 73.8189; kph = 33 x 3.6 = 118.8
    const r = shotSpeed({ ...base, arrivalTime: "0:01.5" });
    expect(r.mph).toBeCloseTo(73.8189, 3);
    expect(r.kph).toBeCloseTo(118.8, 6);
  });
});
