import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import legacyFixture from "../fixtures/legacy-export.json";
import { importLegacy } from "@/lib/store/legacy";
import { inferLegacyDates } from "@/lib/store/legacyDates";
import { createStore, openDb } from "@/lib/store/store";
import type { Store } from "@/lib/store/store";

let n = 0;
const fresh = async () => createStore(await openDb(`legacy-${(n += 1)}`));
const dump = legacyFixture as Record<string, string>;
const AT = new Date("2026-10-04T09:00:00.000Z");
const noon = (y: number, m: number, d: number, i: number) => new Date(Date.UTC(y, m, d, 12) + i).toISOString();

describe("inferLegacyDates", () => {
  it("parses 'MMM D' dates and infers the year from newest to oldest", () => {
    expect(inferLegacyDates(["Dec 28", "Jan 3", "Mar 10"], AT)).toEqual([
      noon(2025, 11, 28, 0),
      noon(2026, 0, 3, 1),
      noon(2026, 2, 10, 2),
    ]);
  });

  it("steps back a year when the newest entry is later in the year than the import date", () => {
    expect(inferLegacyDates(["Nov 2"], AT)).toEqual([noon(2025, 10, 2, 0)]);
  });

  it("keeps the same year for equal days and wraps across several years", () => {
    expect(inferLegacyDates(["Mar 1", "Feb 1", "Feb 1", "Jan 5"], AT)).toEqual([
      noon(2024, 2, 1, 0),
      noon(2025, 1, 1, 1),
      noon(2025, 1, 1, 2),
      noon(2026, 0, 5, 3),
    ]);
  });

  it("keeps full dates with a year as they are and falls back to the import time", () => {
    expect(inferLegacyDates(["2026-03-01T10:00:00.000Z", "nonsense", 5], AT)).toEqual([
      "2026-03-01T10:00:00.000Z",
      AT.toISOString(),
      AT.toISOString(),
    ]);
  });
});

describe("importLegacy dates and ids", () => {
  let store: Store;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(AT);
    store = await fresh();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives skill sessions inferred dates", async () => {
    await importLegacy(store, dump);
    expect((await store.analyses.get("legacy:power:Dec 28:68:0"))?.createdAt).toBe(noon(2025, 11, 28, 0));
    expect((await store.analyses.get("legacy:power:Jan 3:82:0"))?.createdAt).toBe(noon(2026, 0, 3, 1));
    expect((await store.analyses.get("legacy:chip:Mar 12:77:0"))?.createdAt).toBe(noon(2026, 2, 12, 0));
  });

  it("numbers identical date and score pairs within a technique", async () => {
    const history = { power: [{ score: 70, date: "Mar 1" }, { score: 70, date: "Mar 1" }] };
    await importLegacy(store, { footycoach_gemini_v1: JSON.stringify(history) });
    const ids = (await store.analyses.list()).map((a) => a.id).sort();
    expect(ids).toEqual(["legacy:power:Mar 1:70:0", "legacy:power:Mar 1:70:1"]);
  });

  it("adds exactly one session when re-imported after the oldest was dropped and a new one appended", async () => {
    await importLegacy(store, dump);
    const history = JSON.parse(dump.footycoach_gemini_v1) as Record<string, unknown[]>;
    history.power = [...history.power.slice(1), { score: 90, date: "Oct 1" }];
    const res = await importLegacy(store, { ...dump, footycoach_gemini_v1: JSON.stringify(history) });
    expect(res.ok && res.added.analyses).toBe(1);
    expect(await store.analyses.get("legacy:power:Oct 1:90:0")).toBeDefined();
  });
});
