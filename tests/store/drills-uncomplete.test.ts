import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { createStore, openDb } from "@/lib/store/store";

let n = 0;
const at = (day: number, h: number) => new Date(2026, 9, day, h).toISOString();

it("uncomplete removes all completions of that drill on that local day only", async () => {
  const store = createStore(await openDb(`unc-${n++}`));
  const put = (id: string, drillId: string, completedAt: string) =>
    store.db.put("drills", { id, userId: "local", schemaVersion: 1, drillId, completedAt });
  await put("1", "a", at(14, 8));
  await put("2", "a", at(14, 20));
  await put("3", "a", at(13, 9));
  await put("4", "b", at(14, 9));
  await store.drills.uncomplete("a", "2026-10-14");
  const left = (await store.drills.list()).map((d) => d.id).sort();
  expect(left).toEqual(["3", "4"]);
});
