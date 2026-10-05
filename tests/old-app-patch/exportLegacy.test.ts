import { afterEach, expect, it, vi } from "vitest";
import { exportLegacy } from "@/old-app-patch/exportLegacy";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("keeps the object URL alive until after the download starts", () => {
  vi.useFakeTimers();
  localStorage.setItem("footycoach_profile_v1", "{}");
  const create = vi.fn(() => "blob:x");
  const revoke = vi.fn();
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  exportLegacy();
  expect(click).toHaveBeenCalledTimes(1);
  expect(revoke).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(revoke).toHaveBeenCalledWith("blob:x");
});
