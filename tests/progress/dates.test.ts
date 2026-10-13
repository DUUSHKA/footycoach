import { expect, it } from "vitest";
import { dayKey, dayLabel } from "@/lib/progress/dates";

const now = new Date(2026, 9, 13, 15, 0);
const local = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).toISOString();

it("labels today and yesterday", () => {
  expect(dayLabel(local(2026, 9, 13, 1), now)).toBe("Today");
  expect(dayLabel(local(2026, 9, 12, 23), now)).toBe("Yesterday");
});

it("labels older days as day month year", () => {
  expect(dayLabel(local(2026, 9, 11), now)).toBe("11 Oct 2026");
  expect(dayLabel(local(2025, 0, 3), now)).toBe("3 Jan 2025");
});

it("treats the day before the 1st as yesterday", () => {
  expect(dayLabel(local(2026, 9, 31), new Date(2026, 10, 1, 8))).toBe("Yesterday");
});

it("keys by local day", () => {
  expect(dayKey(local(2026, 9, 5, 23))).toBe("2026-10-05");
});
