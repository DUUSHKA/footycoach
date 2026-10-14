import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DrillsView } from "@/app/drills/DrillsView";
import { techniqueIndex } from "@/content/client";
import { drills } from "@/content/drills";
import { CATEGORY_LABELS } from "@/lib/progress/labels";
import { createStore, openDb, type Store } from "@/lib/store/store";

let n = 0;
let store: Store;
let storeP: Promise<Store>;
const now = new Date(2026, 9, 14, 15, 0);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  store = createStore(await openDb(`drills-test-${n++}`));
  storeP = Promise.resolve(store);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const view = (technique?: string) => render(<DrillsView storeP={storeP} now={now} technique={technique} />);
const catOf = (id: string) => techniqueIndex.find((t) => t.id === id)!.category;
const firstShooting = drills.find((d) => catOf(d.techniqueIds[0]) === "shooting")!;
const card = (name: string) => screen.getByRole("heading", { name }).closest("article")!;

it("defaults to Library, with a weekly plan placeholder on the Plan tab", async () => {
  view();
  expect(await screen.findByRole("tab", { name: "Library", selected: true })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Plan" }));
  expect(screen.getByText("Your weekly plan is coming soon.")).toBeInTheDocument();
});

it("filters by category tab and by the difficulty radio group", async () => {
  view();
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  expect(screen.getByRole("heading", { name: firstShooting.name })).toBeInTheDocument();
  const group = screen.getByRole("radiogroup", { name: "Difficulty" });
  expect(within(group).getAllByRole("radio").map((r) => (r as HTMLInputElement).value)).toEqual([
    "All", "Beginner", "Intermediate", "Advanced", "Expert",
  ]);
  const other = ["Beginner", "Intermediate", "Advanced", "Expert"].find((d) => d !== firstShooting.difficulty)!;
  fireEvent.click(within(group).getByRole("radio", { name: other }));
  expect(screen.queryByRole("heading", { name: firstShooting.name })).not.toBeInTheDocument();
  fireEvent.click(within(group).getByRole("radio", { name: firstShooting.difficulty }));
  expect(screen.getByRole("heading", { name: firstShooting.name })).toBeInTheDocument();
});

it("preselects the category of the technique param", async () => {
  const d = drills.find((x) => catOf(x.techniqueIds[0]) !== "shooting")!;
  view(d.techniqueIds[0]);
  expect(await screen.findByRole("heading", { name: d.name })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: CATEGORY_LABELS[catOf(d.techniqueIds[0])], selected: true })).toBeInTheDocument();
});

it("toggles done today, shows stats, and removes only today's completion", async () => {
  await store.db.put("drills", {
    id: "old",
    userId: "local",
    schemaVersion: 1,
    drillId: firstShooting.id,
    completedAt: new Date(2026, 9, 13, 9).toISOString(),
  });
  view();
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  const c = card(firstShooting.name);
  expect(within(c).getByText("Done 1 time · last Yesterday")).toBeInTheDocument();
  const btn = within(c).getByRole("button", { name: "Mark done today" });
  expect(btn).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(btn);
  await waitFor(() =>
    expect(within(c).getByRole("button", { name: "Done today" })).toHaveAttribute("aria-pressed", "true"),
  );
  expect(within(c).getByText("Done 2 times · last Today")).toBeInTheDocument();
  expect(await store.drills.list()).toHaveLength(2);
  fireEvent.click(within(c).getByRole("button", { name: "Done today" }));
  await waitFor(() => expect(within(c).getByRole("button", { name: "Mark done today" })).toBeInTheDocument());
  expect((await store.drills.list()).map((x) => x.id)).toEqual(["old"]);
});

it("shows an inline error and logs a crash when saving fails", async () => {
  vi.spyOn(store.drills, "complete").mockRejectedValue(new Error("boom"));
  view();
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  fireEvent.click((await screen.findAllByRole("button", { name: "Mark done today" }))[0]);
  expect(await screen.findByText("Couldn't save. Try again.")).toBeInTheDocument();
  await waitFor(async () => expect((await store.crashLog.list())[0]?.context).toBe("drills"));
});

it("links the techniques a drill trains and shows setup text", async () => {
  view();
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  const t = techniqueIndex.find((x) => x.id === firstShooting.techniqueIds[0])!;
  const c = card(firstShooting.name);
  expect(within(c).getByRole("link", { name: new RegExp(t.name) })).toHaveAttribute("href", `/technique/${t.id}`);
  expect(within(c).getByText(/Setup:/)).toBeInTheDocument();
});

it("acts on the day at click time when the page stays open past midnight", async () => {
  const yesterday = new Date(2026, 9, 14, 9).toISOString();
  await store.db.put("drills", { id: "y", userId: "local", schemaVersion: 1, drillId: firstShooting.id, completedAt: yesterday });
  vi.setSystemTime(new Date(2026, 9, 14, 23, 50));
  render(<DrillsView storeP={storeP} />);
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  const c = card(firstShooting.name);
  expect(within(c).getByRole("button", { name: "Done today" })).toBeInTheDocument();
  vi.setSystemTime(new Date(2026, 9, 15, 0, 5));
  fireEvent.click(within(c).getByRole("button", { name: "Done today" }));
  await waitFor(async () => expect(await store.drills.list()).toHaveLength(2));
  const ids = (await store.drills.list()).map((d) => d.id);
  expect(ids).toContain("y");
});
