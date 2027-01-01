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

it("defaults to the Plan tab, with Library one tab away", async () => {
  view();
  expect(await screen.findByRole("tab", { name: "Plan", selected: true })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Library" }));
  expect(await screen.findByRole("tab", { name: "Shooting" })).toBeInTheDocument();
});

it("opens the Library when a technique param is given", async () => {
  view("elastico");
  expect(await screen.findByRole("tab", { name: "Library", selected: true })).toBeInTheDocument();
});

it("shows this week with today's card expanded and marked", async () => {
  view();
  expect(await screen.findByRole("heading", { name: "This week" })).toBeInTheDocument();
  expect(screen.getByText("12–18 Oct 2026")).toBeInTheDocument();
  const today = document.querySelector('[aria-current="date"]') as HTMLElement;
  expect(within(today).getByRole("button", { name: /Wednesday/ })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getAllByRole("button", { name: /Today · / })).toHaveLength(1);
  expect(screen.getByRole("button", { name: /Monday/ })).toHaveAttribute("aria-expanded", "false");
  expect(screen.getAllByRole("button", { name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/ })).toHaveLength(7);
});

it("lists today's focus technique link and drills, and toggles a completion", async () => {
  view();
  await screen.findByRole("heading", { name: "This week" });
  const today = document.querySelector('[aria-current="date"]') as HTMLElement;
  const link = within(today).getByRole("link", { name: /^Focus:/ });
  expect(link.getAttribute("href")).toMatch(/^\/technique\//);
  const first = within(today).getAllByRole("button", { name: "Mark done today" })[0];
  fireEvent.click(first);
  await waitFor(() => expect(within(today).getAllByRole("button", { name: "Done today" })).toHaveLength(1));
  expect(await store.drills.list()).toHaveLength(1);
});

it("shows existing completions on today's card", async () => {
  const wed = new Date(2026, 9, 14, 9);
  const probe = render(<DrillsView storeP={storeP} now={now} />);
  await screen.findByRole("heading", { name: "This week" });
  const today = document.querySelector('[aria-current="date"]') as HTMLElement;
  const name = within(today).getAllByRole("heading", { level: 2 })[0].textContent!;
  const drillId = drills.find((d) => d.name === name)!.id;
  probe.unmount();
  await store.db.put("drills", { id: "w", userId: "local", schemaVersion: 1, drillId, completedAt: wed.toISOString() });
  view();
  await screen.findByRole("heading", { name: "This week" });
  const again = document.querySelector('[aria-current="date"]') as HTMLElement;
  expect(within(again).getAllByRole("button", { name: "Done today" }).length).toBeGreaterThan(0);
});

it("shows rest on Sunday", async () => {
  render(<DrillsView storeP={storeP} now={new Date(2026, 9, 18, 10)} />);
  await screen.findByRole("heading", { name: "This week" });
  const today = document.querySelector('[aria-current="date"]') as HTMLElement;
  expect(within(today).getByText("Rest and recovery — let your body adapt.")).toBeInTheDocument();
});

it("filters by category tab and by difficulty, and counts what is shown", async () => {
  view();
  fireEvent.click(await screen.findByRole("tab", { name: "Library" }));
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  expect(screen.getByRole("heading", { name: firstShooting.name })).toBeInTheDocument();
  const filter = screen.getByRole("combobox", { name: "Difficulty" });
  const count = () => screen.getAllByRole("article").length;
  expect(screen.getByRole("status")).toHaveTextContent(`${count()} drills`);
  expect(within(filter).getAllByRole("option").map((o) => (o as HTMLOptionElement).value)).toEqual([
    "All", "Beginner", "Intermediate", "Advanced", "Expert",
  ]);
  const other = ["Beginner", "Intermediate", "Advanced", "Expert"].find((d) => d !== firstShooting.difficulty)!;
  fireEvent.change(filter, { target: { value: other } });
  expect(screen.queryByRole("heading", { name: firstShooting.name })).not.toBeInTheDocument();
  fireEvent.change(filter, { target: { value: firstShooting.difficulty } });
  expect(screen.getByRole("heading", { name: firstShooting.name })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(new RegExp(`^${count()} drills?$`));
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
  fireEvent.click(await screen.findByRole("tab", { name: "Library" }));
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
  fireEvent.click(await screen.findByRole("tab", { name: "Library" }));
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  fireEvent.click((await screen.findAllByRole("button", { name: "Mark done today" }))[0]);
  expect(await screen.findByText("Couldn't save. Try again.")).toBeInTheDocument();
  await waitFor(async () => expect((await store.crashLog.list())[0]?.context).toBe("drills"));
});

it("links the techniques a drill trains and shows setup text", async () => {
  view();
  fireEvent.click(await screen.findByRole("tab", { name: "Library" }));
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
  fireEvent.click(await screen.findByRole("tab", { name: "Library" }));
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  const c = card(firstShooting.name);
  expect(within(c).getByRole("button", { name: "Done today" })).toBeInTheDocument();
  vi.setSystemTime(new Date(2026, 9, 15, 0, 5));
  fireEvent.click(within(c).getByRole("button", { name: "Done today" }));
  await waitFor(async () => expect(await store.drills.list()).toHaveLength(2));
  const ids = (await store.drills.list()).map((d) => d.id);
  expect(ids).toContain("y");
});

const primaries = () => Array.from(document.querySelectorAll("button, a")).filter((e) => /primary/.test(e.className));

it("renders no primary buttons on today's plan card or in a Library category", async () => {
  view();
  await screen.findByRole("heading", { name: "This week" });
  expect(screen.getAllByRole("button", { name: "Mark done today" }).length).toBeGreaterThan(0);
  expect(primaries()).toHaveLength(0);
  fireEvent.click(screen.getByRole("tab", { name: "Library" }));
  fireEvent.click(await screen.findByRole("tab", { name: "Shooting" }));
  expect(screen.getAllByRole("button", { name: "Mark done today" }).length).toBeGreaterThan(0);
  expect(primaries()).toHaveLength(0);
});
