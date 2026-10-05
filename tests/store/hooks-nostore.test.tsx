import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useHistory, useProfile } from "@/lib/store/hooks";

vi.mock("@/lib/store/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store/store")>()),
  getStore: vi.fn(() => Promise.reject(new Error("IndexedDB is not available"))),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

it("useHistory without a store settles to not loading when the store cannot open, without looping", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  let renders = 0;
  const { result } = renderHook(() => {
    renders += 1;
    if (renders > 50) throw new Error("render loop");
    return useHistory("power");
  });
  await act(() => new Promise((r) => setTimeout(r, 100)));
  expect(result.current.loading).toBe(false);
  expect(renders).toBeLessThan(10);
  expect(result.current.failed).toBe(true);
  expect(result.current.items).toEqual([]);
  expect(errors).toHaveBeenCalled();
});

it("useProfile without a store reports loading until the store resolves", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { result } = renderHook(() => useProfile());
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.failed).toBe(true);
});
