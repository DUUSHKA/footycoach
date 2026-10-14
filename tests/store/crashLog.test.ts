import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { logCrash } from "@/lib/store/crashLog";
import { createStore, openDb } from "@/lib/store/store";

let n = 0;
const fresh = async () => createStore(await openDb(`crashlog-${n++}`));

it("records the context and the error message", async () => {
  const store = await fresh();
  await logCrash(Promise.resolve(store), "share", new Error("boom"));
  await logCrash(Promise.resolve(store), "diagram", "plain text");
  const all = await store.crashLog.list();
  expect(all.map((c) => [c.context, c.message]).sort()).toEqual([["diagram", "plain text"], ["share", "boom"]]);
});

it("never throws: no store, a rejected store, a failing add", async () => {
  await expect(logCrash(undefined, "x", new Error("e"))).resolves.toBeUndefined();
  await expect(logCrash(Promise.reject(new Error("no db")), "x", "e")).resolves.toBeUndefined();
  const broken = { crashLog: { add: () => Promise.reject(new Error("full")) } };
  await expect(logCrash(Promise.resolve(broken as never), "x", "e")).resolves.toBeUndefined();
});
