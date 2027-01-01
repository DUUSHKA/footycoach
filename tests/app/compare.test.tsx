import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { CompareView } from "@/app/compare/CompareView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistencyOk, okOutcome, sequenceOk, shotOk } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;
let urls = 0;
const createObjectURL = vi.fn(() => `blob:${++urls}`);
const revokeObjectURL = vi.fn();
const at = (day: number) => new Date(2026, 9, day, 9).toISOString();

beforeEach(async () => {
  store = createStore(await openDb(`compare-test-${n++}`));
  storeP = Promise.resolve(store);
  urls = 0;
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
});

async function put(id: string, day: number, over: Partial<AnalysisRecord> = {}, clipBytes?: number) {
  let videoId: string | undefined;
  if (clipBytes) {
    const v = await store.videos.save(new Blob([new Uint8Array(clipBytes)], { type: "video/mp4" }), { durationSec: 5 });
    if (v.ok) videoId = v.id;
  }
  await store.db.put("analyses", {
    id,
    userId: "local",
    schemaVersion: 1,
    mode: "single",
    techniqueId: "power",
    level: "intermediate",
    result: okOutcome({ overallScore: 70 }),
    createdAt: at(day),
    ...(videoId ? { videoId } : {}),
    ...over,
  } as AnalysisRecord);
}
const score = (s: number, extra = {}) => ({ result: okOutcome({ overallScore: s, ...extra }) });
const view = (props: { technique?: string; a?: string; b?: string } = {}) =>
  render(<CompareView {...props} storeP={storeP} />);
const value = (name: string) => (screen.getByRole("combobox", { name }) as HTMLSelectElement).value;

it("shows the empty state with a link to Train when nothing is comparable", async () => {
  await put("a", 1);
  view();
  expect(await screen.findByText("Compare needs at least two sessions of the same technique.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to Train" })).toHaveAttribute("href", "/");
});

it("lists only eligible techniques and defaults A to the previous and B to the latest session", async () => {
  await put("a", 1, score(60));
  await put("b", 2, score(64));
  await put("c", 3, score(72));
  await put("y", 5, { ...score(50), techniqueId: "curl" });
  view();
  const technique = await screen.findByRole("combobox", { name: "Technique" });
  expect(within(technique).getAllByRole("option").map((o) => o.textContent)).toEqual(["Power Shot"]);
  expect([value("Session A"), value("Session B")]).toEqual(["b", "c"]);
  const options = within(screen.getByRole("combobox", { name: "Session A" })).getAllByRole("option");
  expect(options.map((o) => o.textContent)).toEqual(["3 Oct 2026 · 72", "2 Oct 2026 · 64", "1 Oct 2026 · 60"]);
});

it("shows the signed delta B minus A and updates it when sessions change", async () => {
  await put("a", 1, score(60));
  await put("b", 2, score(75));
  view();
  expect(await screen.findByText("+15")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Session A" }), { target: { value: "b" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Session B" }), { target: { value: "a" } });
  expect(screen.getByText("-15")).toBeInTheDocument();
});

it("preselects from the query and falls back for invalid ids", async () => {
  await put("a", 1, score(60));
  await put("b", 2, score(61));
  await put("c", 3, score(62));
  const first = view({ technique: "power", a: "a", b: "c" });
  await screen.findByRole("combobox", { name: "Session A" });
  expect([value("Session A"), value("Session B")]).toEqual(["a", "c"]);
  first.unmount();
  view({ technique: "power", a: "zzz", b: "qqq" });
  await screen.findByRole("combobox", { name: "Session A" });
  expect([value("Session A"), value("Session B")]).toEqual(["b", "c"]);
});

it("shows per-phase scores with signed deltas and a dash for missing phases", async () => {
  await put("a", 1, score(60, { phaseScores: { "Run-up": 70, Plant: 50 } }));
  await put("b", 2, score(75, { phaseScores: { "Run-up": 66, Contact: 80 } }));
  view();
  const runUp = await screen.findByRole("group", { name: "Run-up" });
  expect(within(runUp).getByText("-4")).toBeInTheDocument();
  expect(within(screen.getByRole("group", { name: "Plant" })).getAllByText("–").length).toBeGreaterThan(0);
});

it("shows strengths and next steps for both sessions", async () => {
  await put("a", 1, score(60, { strengths: ["Balance"], nextStep: "Film side-on" }));
  await put("b", 2, score(75, { strengths: ["Head still"], nextStep: "Hit lower" }));
  view();
  for (const text of ["Balance", "Film side-on", "Head still", "Hit lower"]) {
    expect(await screen.findByText(text)).toBeInTheDocument();
  }
});

it("compares consistency sessions by consistency score and session score only", async () => {
  await put("a", 1, { mode: "consistency", result: consistencyOk({ consistencyScore: 60, sessionScore: 62 }) });
  await put("b", 2, { mode: "consistency", result: consistencyOk({ consistencyScore: 70, sessionScore: 65 }) });
  view();
  expect(await screen.findByText("Consistency score")).toBeInTheDocument();
  expect(screen.getByText("+10")).toBeInTheDocument();
  expect(screen.getByText("+3")).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Run-up" })).toBeNull();
});

it("offers a mode select only when both modes are eligible", async () => {
  await put("a", 1, score(60));
  await put("b", 2, score(61));
  view();
  await screen.findByRole("combobox", { name: "Session A" });
  expect(screen.queryByRole("combobox", { name: "Mode" })).toBeNull();
});

it("plays stored clips, says so when one side's clip is gone, and revokes urls on unmount", async () => {
  await put("a", 1, score(60), 3);
  await put("b", 2, score(70));
  await put("c", 3, score(80), 5);
  const { container, unmount } = view({ technique: "power", a: "a", b: "b" });
  expect(await screen.findByText("This clip is no longer stored.")).toBeInTheDocument();
  expect(container.querySelectorAll("video")).toHaveLength(1);
  expect(container.querySelector("video")).toHaveAttribute("src", "blob:1");
  fireEvent.change(screen.getByRole("combobox", { name: "Session B" }), { target: { value: "c" } });
  await waitFor(() => expect(container.querySelectorAll("video")).toHaveLength(2));
  unmount();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:1");
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:2");
});

it("says imported sessions have no clip", async () => {
  await put("a", 1, { legacy: true, result: { score: 50, phaseScores: {} } });
  await put("b", 2, score(70), 3);
  view();
  expect(await screen.findByText("No clip for imported sessions.")).toBeInTheDocument();
});

it("adds the local time to session options that would read the same", async () => {
  const when = (h: number, m: number) => new Date(2026, 9, 3, h, m).toISOString();
  await put("a", 1, score(60));
  await put("b", 3, { ...score(72), createdAt: when(9, 5) });
  await put("c", 3, { ...score(72), createdAt: when(14, 5) });
  view();
  const options = within(await screen.findByRole("combobox", { name: "Session A" })).getAllByRole("option");
  expect(options.map((o) => o.textContent)).toEqual(["3 Oct 2026 · 72 · 14:05", "3 Oct 2026 · 72 · 09:05", "1 Oct 2026 · 60"]);
});

it("treats sequence sessions as not comparable", async () => {
  await put("s1", 1, { mode: "sequence", techniqueId: "sequence", result: sequenceOk({ overallScore: 95 }) });
  await put("s2", 2, { mode: "sequence", techniqueId: "sequence", result: sequenceOk({ overallScore: 90 }) });
  await put("s3", 3, { mode: "sequence", result: sequenceOk({ overallScore: 90 }) });
  await put("s4", 4, { mode: "sequence", result: sequenceOk({ overallScore: 90 }) });
  view();
  expect(await screen.findByText("Compare needs at least two sessions of the same technique.")).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Technique" })).not.toBeInTheDocument();
});

it("treats shot sessions as not comparable", async () => {
  await put("h1", 1, { mode: "shot", techniqueId: "shot", result: shotOk() });
  await put("h2", 2, { mode: "shot", techniqueId: "shot", result: shotOk() });
  await put("h3", 3, { mode: "shot", result: shotOk() });
  await put("h4", 4, { mode: "shot", result: shotOk() });
  view();
  expect(await screen.findByText("Compare needs at least two sessions of the same technique.")).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Technique" })).not.toBeInTheDocument();
});

it("names each phase once, with a bar for A and for B", async () => {
  await put("a", 1, score(60, { phaseScores: { "Run-up": 70 } }));
  await put("b", 2, score(75, { phaseScores: { "Run-up": 66 } }));
  view();
  const runUp = await screen.findByRole("group", { name: "Run-up" });
  expect(within(runUp).getAllByText("Run-up")).toHaveLength(1);
  expect(runUp).toHaveTextContent("Run-up-4A70B66");
});

it("replaces the clip area with one line when neither clip is stored", async () => {
  await put("a", 1, score(60));
  await put("b", 2, score(70));
  view();
  expect(await screen.findByText("No clips stored for these sessions.")).toBeInTheDocument();
  expect(screen.queryByText("This clip is no longer stored.")).not.toBeInTheDocument();
});

it("says which session each list of strengths belongs to", async () => {
  await put("a", 1, score(60, { strengths: ["Balance"] }));
  await put("b", 2, score(75, { strengths: ["Head still"] }));
  view();
  const strengths = within(await screen.findByRole("region", { name: "Strengths" }));
  expect(strengths.getByRole("list", { name: "Session A" })).toHaveTextContent("Balance");
  expect(strengths.getByRole("list", { name: "Session B" })).toHaveTextContent("Head still");
});
