import { describe, expect, it } from "vitest";
import { buildMarkers, fixSeekTime } from "@/lib/results/markers";
import { single } from "./fixtures";

const imp = (timestamp: string) => ({ phase: "P", issue: `Issue ${timestamp}`, fix: "f", proComparison: "c", timestamp });

describe("buildMarkers", () => {
  it("adds a contact marker and one fix marker per valid improvement", () => {
    const m = buildMarkers(single({ contactAt: "0:02", improvements: [imp("0:04"), imp("0:06")] }), 9);
    expect(m).toEqual([
      { id: "contact", timeSec: 2, label: "Ball contact", kind: "contact" },
      { id: "fix-0", timeSec: 4, label: "P: Issue 0:04", kind: "fix" },
      { id: "fix-1", timeSec: 6, label: "P: Issue 0:06", kind: "fix" },
    ]);
  });

  it("skips malformed and past-the-end timestamps on a 9 s clip", () => {
    const m = buildMarkers(
      single({ contactAt: "", improvements: [imp("0:2"), imp(""), imp("1:05"), imp("0:08")] }),
      9,
    );
    expect(m).toEqual([{ id: "fix-3", timeSec: 8, label: "P: Issue 0:08", kind: "fix" }]);
  });

  it("keeps parseable timestamps when the duration is unknown", () => {
    const m = buildMarkers(single({ contactAt: "1:05", improvements: [] }));
    expect(m).toEqual([{ id: "contact", timeSec: 65, label: "Ball contact", kind: "contact" }]);
  });
});

describe("fixSeekTime", () => {
  it("returns the time only when it parses and fits the clip", () => {
    expect(fixSeekTime("0:04", 9)).toBe(4);
    expect(fixSeekTime("0:2", 9)).toBeNull();
    expect(fixSeekTime("", 9)).toBeNull();
    expect(fixSeekTime("1:05", 9)).toBeNull();
    expect(fixSeekTime("0:04", undefined)).toBeNull();
  });
});
