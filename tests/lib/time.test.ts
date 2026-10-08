import { parseTimestamp } from "@/lib/time";

describe("parseTimestamp", () => {
  it.each([
    ["0:02", 2],
    ["1:05", 65],
    ["12:30", 750],
    ["12", 12],
    ["12.5", 12.5],
    ["0:02.4", 2.4],
    ["1:05.5", 65.5],
    ["0:00.0", 0],
  ])("parses %s", (input, expected) => {
    expect(parseTimestamp(input)).toBe(expected);
  });

  it.each(["0:2", "", "-3", "-0:05", "abc", "1:60", "0:6x", "1:2:03", " 5", "0:02.45", "0:02.", "0:2.4", "0:60.0"])("rejects %j", (input) => {
    expect(parseTimestamp(input)).toBeNull();
  });
});
