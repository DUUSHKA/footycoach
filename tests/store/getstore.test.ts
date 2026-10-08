import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("@/lib/store/db");
});

describe("getStore", () => {
  it("retries opening the database after a failure", async () => {
    const real = await vi.importActual<typeof import("@/lib/store/db")>("@/lib/store/db");
    const openDb = vi
      .fn()
      .mockRejectedValueOnce(new Error("open failed"))
      .mockImplementation(() => real.openDb("getstore-retry"));
    vi.resetModules();
    vi.doMock("@/lib/store/db", () => ({ ...real, openDb }));
    const { getStore } = await import("@/lib/store/store");

    await expect(getStore()).rejects.toThrow("open failed");
    const store = await getStore();
    expect(store.profile).toBeDefined();
    expect(openDb).toHaveBeenCalledTimes(2);
    expect(await getStore()).toBe(store);
    expect(openDb).toHaveBeenCalledTimes(2);
  });
});
