import "fake-indexeddb/auto";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { TechniqueView } from "@/app/technique/[id]/TechniqueView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistencyOk, okOutcome, refilmOutcome, sequenceOk, shotOk } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;
const now = new Date(2026, 9, 13, 15, 0);
const at = (day: number, h = 9) => new Date(2026, 9, day, h).toISOString();

beforeEach(async () => {
  store = createStore(await openDb(`technique-test-${n++}`));
  storeP = Promise.resolve(store);
});

async function put(id: string, over: Partial<AnalysisRecord>) {
  const r: AnalysisRecord = {
    id,
    userId: "local",
    schemaVersion: 1,
    mode: "single",
    techniqueId: "power",
    level: "intermediate",
    result: okOutcome({ overallScore: 70 }),
    createdAt: at(13),
    ...over,
  };
  await store.db.put("analyses", r);
}

const view = (id = "power") => render(<TechniqueView id={id} storeP={storeP} now={now} />);

it("shows name, alias, difficulty, best with tier and signed trend, and the analyse link", async () => {
  await put("a", { result: okOutcome({ overallScore: 70 }), createdAt: at(10) });
  await put("b", { result: okOutcome({ overallScore: 82 }), createdAt: at(11) });
  view();
  expect(await screen.findByText(/Best 82 · Gold/)).toHaveTextContent("Best 82 · Gold · +12");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Power Shot$/);
  expect(screen.getByRole("link", { name: "Analyse a clip" })).toHaveAttribute("href", "/analyze?technique=power");
});

it("hides the trend with a single session", async () => {
  await put("a", {});
  view();
  expect(await screen.findByText(/Best 70/)).toHaveTextContent(/^Best 70 · Silver$/);
});

it("collapses the filming tips until opened", async () => {
  view();
  const toggle = await screen.findByRole("button", { name: "Filming tips" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
});

it("groups sessions by day, newest first, with mode labels and result links", async () => {
  await put("today1", { createdAt: at(13, 8), result: okOutcome({ overallScore: 60 }) });
  await put("today2", { createdAt: at(13, 12), mode: "consistency", result: consistencyOk({ sessionScore: 77 }) });
  await put("yest", { createdAt: at(12), result: okOutcome({ overallScore: 65 }) });
  await put("old", { createdAt: at(3), legacy: true, result: { score: 55, phaseScores: {} } });
  view();
  await screen.findByRole("heading", { name: "Today" });
  const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
  expect(headings).toEqual(["Today", "Yesterday", "3 Oct 2026"]);

  const today = within(screen.getByRole("region", { name: "Today" })).getAllByRole("link");
  expect(today.map((l) => l.textContent)).toEqual(["Several reps77", "One rep60"]);
  expect(today[0]).toHaveAttribute("href", "/results/today2");
  expect(within(screen.getByRole("region", { name: "3 Oct 2026" })).getByRole("link")).toHaveTextContent("Imported55");
});

it("shows Refilm for refilm sessions, with the score as secondary text", async () => {
  await put("r1", { result: refilmOutcome() });
  view();
  const link = await screen.findByRole("link", { name: /Refilm/ });
  expect(link).toHaveAttribute("href", "/results/r1");
  expect(link).toHaveTextContent("One repRefilm");
});

it("shows an empty state with no sessions", async () => {
  view();
  expect(await screen.findByText("No sessions yet. Analyse your first clip.")).toBeInTheDocument();
});

it("explains an unknown technique and links back to Train", async () => {
  view("nope");
  expect(screen.getByText("This technique doesn't exist.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to Train" })).toHaveAttribute("href", "/");
});

it("lists up to 4 drills for the technique, linking to the drills page", async () => {
  view();
  fireEvent.click(await screen.findByRole("button", { name: /Drills for this technique/ }));
  const region = screen.getByRole("region", { name: "Drills for this technique" });
  const links = within(region).getAllByRole("link");
  expect(links.length).toBeGreaterThan(0);
  expect(links.length).toBeLessThanOrEqual(4);
  expect(links[0]).toHaveAttribute("href", "/drills?technique=power");
});

it("does not list sequence sessions", async () => {
  await put("one", { createdAt: at(13, 8), result: okOutcome({ overallScore: 60 }) });
  await put("seq-a", { mode: "sequence", techniqueId: "sequence", createdAt: at(13, 9), result: sequenceOk({ overallScore: 95 }) });
  await put("seq-b", { mode: "sequence", createdAt: at(13, 10), result: sequenceOk({ overallScore: 95 }) });
  view();
  const links = await screen.findAllByRole("link", { name: /^One rep/ });
  expect(links).toHaveLength(1);
  const list = within(screen.getByRole("region", { name: "Today" })).getAllByRole("link");
  expect(list.map((l) => l.getAttribute("href"))).toEqual(["/results/one"]);
  expect(screen.getByText("Best 60 · Silver")).toBeInTheDocument();
});

it("does not list shot sessions", async () => {
  await put("one", { createdAt: at(13, 8), result: okOutcome({ overallScore: 60 }) });
  await put("shot-a", { mode: "shot", techniqueId: "shot", createdAt: at(13, 9), result: shotOk() });
  await put("shot-b", { mode: "shot", createdAt: at(13, 10), result: shotOk() });
  view();
  const links = await screen.findAllByRole("link", { name: /^One rep/ });
  expect(links).toHaveLength(1);
  const list = within(screen.getByRole("region", { name: "Today" })).getAllByRole("link");
  expect(list.map((l) => l.getAttribute("href"))).toEqual(["/results/one"]);
  expect(screen.getByText("Best 60 · Silver")).toBeInTheDocument();
});