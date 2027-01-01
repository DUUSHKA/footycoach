import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { TrainHub } from "@/app/_train/TrainHub";
import { DrillsView } from "@/app/drills/DrillsView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import { okOutcome, refilmOutcome, single } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;

beforeEach(async () => {
  store = createStore(await openDb(`train-test-${n++}`));
  storeP = Promise.resolve(store);
});

const profileIn = { name: "Sam", foot: "right", level: "intermediate", units: "metric", proGender: "all" } as const;
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

async function put(score: number, techniqueId: string, createdAt: string) {
  const r: AnalysisRecord = {
    id: `a${n}-${techniqueId}-${createdAt}`,
    userId: "local",
    schemaVersion: 1,
    mode: "single",
    techniqueId,
    level: "intermediate",
    result: okOutcome({ overallScore: score }),
    createdAt,
  };
  await store.db.put("analyses", r);
}

async function seedHigh() {
  const ids = ["power", "power", "power", "roulette", "roulette", "roulette"];
  for (const [i, id] of ids.entries()) await put(85, id, at(i + 1));
}

it("shows the header line and lists a category's techniques with tiers", async () => {
  await store.profile.set(profileIn);
  await put(82, "power", at(1));
  await put(70, "power", at(2));
  render(<TrainHub storeP={storeP} />);
  expect(await screen.findByText("Sam · Intermediate · 2 sessions")).toBeInTheDocument();

  expect(screen.getByRole("tab", { name: "Shooting" })).toHaveAttribute("aria-selected", "true");
  const panel = screen.getByRole("tabpanel");
  const power = within(panel).getByRole("link", { name: /Power Shot/ });
  expect(power).toHaveAttribute("href", "/technique/power");
  expect(power).toHaveTextContent("Best 82");
  expect(power).toHaveTextContent("Gold");
  expect(within(panel).getByRole("link", { name: /Low Shot/ })).toHaveTextContent("Not tried yet");

  fireEvent.click(screen.getByRole("tab", { name: "Dribbling" }));
  expect(screen.getByRole("tab", { name: "Dribbling" })).toHaveAttribute("aria-selected", "true");
  expect(within(screen.getByRole("tabpanel")).getByRole("link", { name: /Roulette/ })).toHaveAttribute(
    "href",
    "/technique/roulette",
  );
  // Scoped to the list: the latest result above it also links to Power Shot.
  expect(within(screen.getByRole("tabpanel")).queryByRole("link", { name: /Power Shot/ })).not.toBeInTheDocument();
});

it("has eight sentence-case category tabs", async () => {
  render(<TrainHub storeP={storeP} />);
  const tabs = await screen.findAllByRole("tab");
  expect(tabs.map((t) => t.textContent)).toEqual([
    "Shooting",
    "Dribbling",
    "Passing",
    "First touch",
    "Defending",
    "Physical",
    "Freestyle",
    "Set pieces",
  ]);
});

it("uses Player and Intermediate and shows no banner without a profile", async () => {
  await seedHigh();
  render(<TrainHub storeP={storeP} />);
  expect(await screen.findByText("Player · Intermediate · 6 sessions")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Move to/ })).not.toBeInTheDocument();
});

it("shows no banner with fewer than 5 scores", async () => {
  await store.profile.set(profileIn);
  for (const d of [1, 2, 3, 4]) await put(90, "power", at(d));
  render(<TrainHub storeP={storeP} />);
  await screen.findByText("Sam · Intermediate · 4 sessions");
  expect(screen.queryByRole("button", { name: /Move to/ })).not.toBeInTheDocument();
});

it("Stay hides the banner until a newer scored session", async () => {
  await store.profile.set(profileIn);
  await seedHigh();
  const first = render(<TrainHub storeP={storeP} />);
  expect(await screen.findByRole("button", { name: "Move to Advanced" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Stay at Intermediate" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: /Move to/ })).not.toBeInTheDocument());
  expect((await store.profile.get())?.levelRecDismissedAt).toEqual(expect.any(String));
  first.unmount();

  const again = render(<TrainHub storeP={storeP} />);
  await screen.findByText("Sam · Intermediate · 6 sessions");
  expect(screen.queryByRole("button", { name: /Move to/ })).not.toBeInTheDocument();
  again.unmount();

  await put(85, "power", "2099-01-01T00:00:00.000Z");
  render(<TrainHub storeP={storeP} />);
  expect(await screen.findByRole("button", { name: "Move to Advanced" })).toBeInTheDocument();
});

it("Move updates the level and the level history", async () => {
  await store.profile.set(profileIn);
  await seedHigh();
  render(<TrainHub storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Move to Advanced" }));
  expect(await screen.findByText("Sam · Advanced · 6 sessions")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Move to/ })).not.toBeInTheDocument();
  const saved = await store.profile.get();
  expect(saved?.level).toBe("advanced");
  expect(saved?.levelHistory).toEqual([{ level: "advanced", at: expect.any(String), note: "Moved from Intermediate" }]);
});

it("shows a short status and logs to the crash log when the level cannot be saved", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await store.profile.set(profileIn);
  await seedHigh();
  render(<TrainHub storeP={storeP} />);
  const move = await screen.findByRole("button", { name: "Move to Advanced" });
  vi.spyOn(store.profile, "set").mockRejectedValueOnce(new Error("disk full"));
  fireEvent.click(move);
  expect(await screen.findByText("Couldn't update your level.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Move to Advanced" })).toBeInTheDocument();
  expect((await store.crashLog.list()).some((c) => c.message.includes("disk full"))).toBe(true);
});

it("links to sequence mode", async () => {
  render(<TrainHub storeP={storeP} />);
  expect(await screen.findByRole("link", { name: "Film a sequence" })).toHaveAttribute("href", "/analyze?mode=sequence");
});

it("links to shot mode", async () => {
  render(<TrainHub storeP={storeP} />);
  expect(await screen.findByRole("link", { name: "Analyse a shot" })).toHaveAttribute("href", "/analyze?mode=shot");
});

it("leads with Analyse a clip", async () => {
  render(<TrainHub storeP={storeP} />);
  expect(await screen.findByRole("link", { name: "Analyse a clip" })).toHaveAttribute("href", "/analyze");
});

it("links to the latest scored result with its change", async () => {
  await put(60, "power", at(1));
  await put(72, "power", at(3));
  await put(50, "roulette", at(2));
  render(<TrainHub storeP={storeP} />);
  const latest = await screen.findByRole("link", { name: /Latest result/ });
  expect(latest).toHaveAttribute("href", `/results/a${n}-power-${at(3)}`);
  expect(latest).toHaveTextContent("Power Shot");
  expect(latest).toHaveTextContent("72");
  expect(latest).toHaveTextContent("+12");
});

it("shows no latest result when nothing is scored, including an unscored refilm", async () => {
  await store.db.put("analyses", {
    id: "refilm", userId: "local", schemaVersion: 1, mode: "single", techniqueId: "power",
    level: "intermediate", result: { ...refilmOutcome(), result: single({ overallScore: 0 }) }, createdAt: at(1),
  });
  render(<TrainHub storeP={storeP} />);
  await screen.findByText("Player · Intermediate · 0 sessions");
  expect(screen.queryByRole("link", { name: /Latest result/ })).not.toBeInTheDocument();
});

it("links to today's plan with the same focus the Drills page shows", async () => {
  await put(82, "power", at(1));
  const wednesday = new Date(2026, 9, 14, 15);
  const hub = render(<TrainHub storeP={storeP} now={wednesday} />);
  const plan = await screen.findByRole("link", { name: /Today's plan/ });
  expect(plan).toHaveAttribute("href", "/drills");
  const text = plan.textContent!;
  hub.unmount();
  render(<DrillsView storeP={storeP} now={wednesday} />);
  const focus = (await screen.findByRole("link", { name: /^Focus:/ })).textContent!.replace("Focus: ", "");
  expect(text).toContain(focus);
});

it("says it is a rest day on Sunday", async () => {
  await put(82, "power", at(1));
  render(<TrainHub storeP={storeP} now={new Date(2026, 9, 18, 10)} />);
  expect(await screen.findByRole("link", { name: /Today's plan/ })).toHaveTextContent("Rest day");
});

it("leaves the plan out until there is a session", async () => {
  render(<TrainHub storeP={storeP} />);
  await screen.findByRole("heading", { name: "No sessions yet" });
  expect(screen.queryByRole("link", { name: /Today's plan/ })).not.toBeInTheDocument();
});
