import "fake-indexeddb/auto";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { ProgressView } from "@/app/progress/ProgressView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistencyOk, okOutcome, sequenceOk, sequenceRefilm, shotOk, shotRefilm } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;
const now = new Date(2026, 9, 20, 12);
const at = (day: number, h = 9) => new Date(2026, 9, day, h).toISOString();

beforeEach(async () => {
  store = createStore(await openDb(`progress-test-${n++}`));
  storeP = Promise.resolve(store);
});

async function put(techniqueId: string, createdAt: string, over: Partial<AnalysisRecord> = {}) {
  const r: AnalysisRecord = {
    id: `r${n}-${techniqueId}-${createdAt}`,
    userId: "local",
    schemaVersion: 1,
    mode: "single",
    techniqueId,
    level: "intermediate",
    result: okOutcome(),
    createdAt,
    ...over,
  };
  await store.db.put("analyses", r);
}

// power 60 then 82 (Run-up 50 then 70), low_shot 50 then 45, roulette 90 once.
async function seed() {
  await put("power", at(10), { result: okOutcome({ overallScore: 60, phaseScores: { "Run-up": 50, "Plant foot": 65 } }) });
  await put("power", at(11), { result: okOutcome({ overallScore: 82 }) });
  await put("low_shot", at(12), { result: okOutcome({ overallScore: 50 }) });
  await put("low_shot", at(13), { result: okOutcome({ overallScore: 45 }) });
  await put("roulette", at(9), { result: okOutcome({ overallScore: 90 }) });
}

const view = () => render(<ProgressView storeP={storeP} now={now} />);
const openTab = async (name: string) => {
  fireEvent.click(await screen.findByRole("tab", { name }));
  return screen.getByRole("tabpanel", { name });
};
const region = (panel: HTMLElement, name: string) => within(within(panel).getByRole("region", { name }));

it("shows an empty state with a link to Analyse when nothing is scored", async () => {
  await put("power", at(10), { legacy: true, result: { phaseScores: {} } });
  view();
  expect(await screen.findByText("No scored sessions yet. Analyse a clip to see your progress.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Analyse a clip" })).toHaveAttribute("href", "/analyze");
  expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
});

it("has five tabs, Scores first, a summary line and a compare link", async () => {
  await seed();
  view();
  const tabs = await screen.findAllByRole("tab");
  expect(tabs.map((t) => t.textContent)).toEqual(["Scores", "Overview", "Level", "Badges", "Gaps"]);
  expect(tabs[0]).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("5 scored sessions · 3 techniques trained")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Compare two sessions" })).toHaveAttribute("href", "/compare");
});

it("Scores lists each trained technique, newest session first, with best, latest, average, trend and count", async () => {
  await seed();
  await put("roulette", at(1), { mode: "consistency", result: consistencyOk({ sessionScore: 70 }) });
  view();
  const panel = await screen.findByRole("tabpanel", { name: "Scores" });
  const rows = within(panel).getAllByRole("row").slice(1);
  expect(rows.map((r) => [r.querySelector("th")?.textContent, ...within(r).getAllByRole("cell").map((c) => c.textContent)])).toEqual([
    ["Low Shot", "50", "45", "48", "-5", "2"],
    ["Power Shot", "82", "82", "71", "+22", "2"],
    ["Roulette", "90", "90", "80", "–", "2"],
  ]);
  expect(within(rows[0]).getByRole("link", { name: "Low Shot" })).toHaveAttribute("href", "/technique/low_shot");
});

it("Overview draws the radar and lists trained counts and averages per category", async () => {
  await seed();
  const { container } = view();
  const panel = await openTab("Overview");
  expect(container.querySelectorAll("[data-axis]")).toHaveLength(8);
  const cells = (name: RegExp) =>
    within(within(panel).getByRole("row", { name })).getAllByRole("cell").map((c) => c.textContent);
  expect(cells(/^Shooting/)).toEqual([expect.stringMatching(/^2\/\d+$/), "66"]);
  expect(cells(/^Passing/)).toEqual([expect.stringMatching(/^0\/\d+$/), "–"]);
});

it("Overview text alternative says not trained for categories without sessions", async () => {
  await seed();
  view();
  const panel = await openTab("Overview");
  const items = within(within(panel).getByRole("list", { name: "Category averages" }))
    .getAllByRole("listitem")
    .map((li) => li.textContent);
  expect(items).toContain("Shooting: 66");
  expect(items).toContain("Passing: not trained");
});

it("Level shows progress bars, technique levels around the profile level, and history newest first", async () => {
  await seed();
  await store.profile.set({
    name: "Sam",
    foot: "right",
    level: "advanced",
    units: "metric",
    proGender: "all",
    levelHistory: [
      { level: "intermediate", at: at(1), note: "Moved from Beginner" },
      { level: "advanced", at: at(5), note: "Moved from Intermediate" },
    ],
  });
  view();
  const panel = await openTab("Level");
  expect(within(panel).getByText("How close you are to each target.")).toBeInTheDocument();
  const bar = (name: string) => within(panel).getByText(name).parentElement;
  expect(bar("Average 75 or higher")).toHaveTextContent("87%");
  expect(bar("60% of sessions 78 or higher")).toHaveTextContent("67%");
  expect(bar("Overall")).toHaveTextContent("77%");
  expect(region(panel, "Above your level").getByRole("listitem")).toHaveTextContent("Power Shot · Semi-pro");
  expect(region(panel, "Needs work for your level").getByRole("listitem")).toHaveTextContent("Low Shot · Intermediate");
  expect(region(panel, "Level history").getAllByRole("listitem").map((li) => li.textContent)).toEqual([
    "Advanced · 5 Oct 2026 · Moved from Intermediate",
    "Intermediate · 1 Oct 2026 · Moved from Beginner",
  ]);
});

it("Level explains what is missing with few scores and no history", async () => {
  await put("power", at(10), { result: okOutcome({ overallScore: 70 }) });
  view();
  const panel = await openTab("Level");
  expect(within(panel).getByText("Score 3 sessions to see your level progress.")).toBeInTheDocument();
  expect(within(panel).getByText("No level changes yet.")).toBeInTheDocument();
});

it("Badges shows earned badges with their date, unearned ones dimmed, and tiers per technique", async () => {
  await seed();
  await store.db.put("badges", { id: "badge:sniper", userId: "local", schemaVersion: 1, badgeId: "sniper", earnedAt: at(13) });
  view();
  const panel = await openTab("Badges");
  const items = within(within(panel).getByRole("list", { name: "Badges" })).getAllByRole("listitem");
  expect(items).toHaveLength(10);
  const sniper = items.find((li) => li.textContent?.includes("Top corner sniper"));
  expect(sniper).toHaveTextContent("Earned 13 Oct 2026");
  expect(sniper).toHaveAttribute("data-earned", "true");
  const finisher = items.find((li) => li.textContent?.includes("Clinical finisher"));
  expect(finisher).toHaveTextContent("Gold on 3 shooting techniques");
  expect(finisher).toHaveTextContent("Not earned yet");
  expect(finisher).toHaveAttribute("data-earned", "false");
  const tiers = within(within(panel).getByRole("list", { name: "Technique tiers" })).getAllByRole("listitem");
  expect(tiers.map((li) => li.textContent)).toEqual(["Low Shot · Bronze", "Power Shot · Gold", "Roulette · Elite"]);
});

it("Gaps shows weakest techniques with drills, weak phases and untrained techniques", async () => {
  await seed();
  view();
  const panel = await openTab("Gaps");
  const weakest = region(panel, "Weakest techniques").getAllByRole("listitem");
  expect(weakest.map((li) => li.querySelector("a")?.textContent)).toEqual(["Low Shot", "Power Shot", "Roulette"]);
  expect(weakest[0]).toHaveTextContent("Best 50");
  expect(weakest[0]).toHaveTextContent("Low Shot Finishing · Cutback Finishing Circuit");
  const phases = region(panel, "Weakest phases").getAllByRole("listitem");
  expect(phases[0]).toHaveTextContent("Power Shot · Run-up · 60");
  expect(phases.length).toBeLessThanOrEqual(4);
  const untrained = region(panel, "Not tried yet").getAllByRole("link");
  expect(untrained.map((a) => a.getAttribute("href"))).toEqual([
    "/technique/inside_foot_curl",
    "/technique/driven_curl",
    "/technique/chip",
  ]);
});

const seq = (id: string, createdAt: string, result = sequenceOk({ overallScore: 95 })) =>
  put("sequence", createdAt, { id, mode: "sequence", result });

it("Overview lists sequence sessions newest first, linking to their results, and leaves stats alone", async () => {
  await seed();
  await seq("seq-old", at(14));
  await seq("seq-new", at(15), sequenceOk({ overallScore: 64 }));
  view();
  expect(await screen.findByText("5 scored sessions · 3 techniques trained")).toBeInTheDocument();
  const panel = await openTab("Overview");
  const rows = region(panel, "Sequences").getAllByRole("link");
  expect(rows.map((r) => r.getAttribute("href"))).toEqual(["/results/seq-new", "/results/seq-old"]);
  expect(rows[0]).toHaveTextContent("15 Oct 2026");
  expect(rows[0]).toHaveTextContent("3 techniques");
  expect(rows[0]).toHaveTextContent("Inside Foot Curl, Shoulder Drop, Driven Curl");
  expect(rows[0]).toHaveTextContent("64");
  expect(within(panel).queryByText("Sequence")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Scores" }));
  expect(within(screen.getByRole("tabpanel", { name: "Scores" })).getAllByRole("row")).toHaveLength(4);
});

it("Overview shows a refilm sequence without a score", async () => {
  await seed();
  await seq("seq-re", at(15), sequenceRefilm());
  view();
  const panel = await openTab("Overview");
  expect(region(panel, "Sequences").getByRole("link")).toHaveTextContent("Refilm");
});

it("Overview hides the Sequences block when there are none", async () => {
  await seed();
  view();
  const panel = await openTab("Overview");
  expect(within(panel).queryByRole("region", { name: "Sequences" })).not.toBeInTheDocument();
});

it("with only sequence sessions it shows the empty message and the Sequences list", async () => {
  await seq("seq-only", at(15));
  view();
  expect(await screen.findByText("No scored sessions yet. Analyse a clip to see your progress.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /3 techniques/ })).toHaveAttribute("href", "/results/seq-only");
});

const shotAt = (id: string, createdAt: string, result = shotOk()) => put("shot", createdAt, { id, mode: "shot", result });

it("Overview lists shot sessions newest first, linking to their results, and leaves stats alone", async () => {
  await seed();
  await shotAt("shot-old", at(14));
  await shotAt("shot-new", at(15), shotOk({ mode: "penalty", zone: "BL" }));
  view();
  expect(await screen.findByText("5 scored sessions · 3 techniques trained")).toBeInTheDocument();
  const panel = await openTab("Overview");
  const rows = region(panel, "Shots").getAllByRole("link");
  expect(rows.map((r) => r.getAttribute("href"))).toEqual(["/results/shot-new", "/results/shot-old"]);
  expect(rows[0]).toHaveTextContent("15 Oct 2026");
  expect(rows[0]).toHaveTextContent("Penalty");
  expect(rows[0]).toHaveTextContent("Bottom left");
  expect(rows[0]).toHaveTextContent("62 mph");
  expect(rows[0]).toHaveTextContent("Measured");
  expect(rows[0]).toHaveTextContent(/vs semi-pro: \d+%/);
  expect(rows[1]).toHaveTextContent("Open play");
  expect(within(panel).queryByText("Shot")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Scores" }));
  expect(within(screen.getByRole("tabpanel", { name: "Scores" })).getAllByRole("row")).toHaveLength(4);
});

it("Overview shows a refilm shot", async () => {
  await seed();
  await shotAt("shot-re", at(15), shotRefilm());
  view();
  const panel = await openTab("Overview");
  const row = region(panel, "Shots").getByRole("link");
  expect(row).toHaveAttribute("href", "/results/shot-re");
  expect(row).toHaveTextContent("Refilm");
  expect(row).not.toHaveTextContent("mph");
  expect(row).not.toHaveTextContent("vs semi-pro");
  expect(row).not.toHaveTextContent("Top right");
});

it("Overview hides the Shots block when there are none", async () => {
  await seed();
  view();
  const panel = await openTab("Overview");
  expect(within(panel).queryByRole("region", { name: "Shots" })).not.toBeInTheDocument();
});

it("with only shot sessions it shows the empty message and the Shots list", async () => {
  await shotAt("shot-only", at(15));
  view();
  expect(await screen.findByText("No scored sessions yet. Analyse a clip to see your progress.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Open play/ })).toHaveAttribute("href", "/results/shot-only");
});

it("Scores draws the last-trained technique's trend from single-rep sessions", async () => {
  await seed();
  await put("low_shot", at(14), { mode: "consistency", result: consistencyOk({ sessionScore: 99 }) });
  view();
  const panel = await screen.findByRole("tabpanel", { name: "Scores" });
  const items = within(within(panel).getByRole("list", { name: "Low Shot scores" })).getAllByRole("listitem");
  expect(items.map((i) => i.textContent)).toEqual(["12 Oct 2026: 50", "13 Oct 2026: 45"]);
});

it("Scores draws no trend from a single session", async () => {
  await put("roulette", at(9));
  const { container } = view();
  await screen.findByRole("tabpanel", { name: "Scores" });
  expect(container.querySelector("[data-point]")).toBeNull();
});
