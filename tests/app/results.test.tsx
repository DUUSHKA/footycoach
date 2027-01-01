import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import type { AnalysisOutcome } from "@/lib/engine/result";
import { techniqueStats } from "@/lib/progress/stats";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE } from "@/lib/store/useStoreP";
import { measurements, okOutcome, refilmOutcome } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;
const createObjectURL = vi.fn(() => "blob:clip");
const revokeObjectURL = vi.fn();

beforeEach(async () => {
  store = createStore(await openDb(`results-screen-${n++}`));
  storeP = Promise.resolve(store);
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
});

afterEach(() => vi.restoreAllMocks());

const TECH = "inside_foot_curl";

async function saveAnalysis(result: unknown, opts: { video?: boolean; legacy?: true } = {}) {
  let videoId: string | undefined;
  if (opts.video) {
    const v = await store.videos.save(new Blob([new Uint8Array(4)], { type: "video/mp4" }), { durationSec: 9 });
    if (v.ok) videoId = v.id;
  }
  const rec = await store.analyses.put({
    mode: "single",
    techniqueId: TECH,
    level: "intermediate",
    result,
    ...(videoId ? { videoId } : {}),
    ...(opts.legacy ? { legacy: true as const } : {}),
  });
  return { id: rec.id, videoId };
}

const full = (): AnalysisOutcome => okOutcome({}, { matchedProId: "messi_curl", measurements: measurements() });

function loadMetadata(container: HTMLElement, seconds = 9) {
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { value: seconds, configurable: true });
  fireEvent.loadedMetadata(video);
  return video;
}

const SECTIONS = [
  "Replay moments",
  "Phase scores, timing and contact",
  "All fixes and strengths",
  "Body mechanics",
  "Drill and path to 90+",
];

const before = (a: Element, b: Element) =>
  expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

it("renders the sections in order with the extra detail collapsed", async () => {
  const { id } = await saveAnalysis(full(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByRole("heading", { level: 1, name: "Inside Foot Curl" })).toBeInTheDocument();
  const closest = await screen.findByText(/Closest to Lionel Messi/);
  expect(closest).toHaveTextContent("Low Roll into the Bottom Corner");

  const order = [
    container.querySelector("video")!,
    screen.getByText("72"),
    screen.getByRole("heading", { name: "Fix this first" }),
    closest,
    ...SECTIONS.map((name) => screen.getByRole("button", { name })),
  ];
  order.slice(1).forEach((el, i) => before(order[i], el));
  for (const name of SECTIONS) {
    expect(screen.getByRole("button", { name })).toHaveAttribute("aria-expanded", "false");
  }
  expect(screen.getByText("Intermediate level")).toBeInTheDocument();
  expect(screen.getByText("80% confidence")).toBeInTheDocument();
  expect(screen.getAllByText("Plant foot too far")).toHaveLength(2);
  expect(screen.getByText("1.3 × shoulder width")).toBeInTheDocument();
  expect(screen.getByText("40 of 50 frames")).toBeInTheDocument();
  expect(screen.getByText("Wall curls")).toBeInTheDocument();
  expect(screen.getByText("More hip drive.")).toBeInTheDocument();
  const ask = screen.getByRole("button", { name: "Ask your coach" });
  before(screen.getByRole("button", { name: SECTIONS.at(-1)! }), ask);
  expect(screen.queryByRole("textbox", { name: "Your question" })).toBeNull();
  expect(screen.queryByText("This clip is no longer stored.")).toBeNull();
});

it("seeks the player when Show me is pressed and shows replay markers", async () => {
  const { id } = await saveAnalysis(full(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: "Fix this first" });
  expect(screen.queryByRole("button", { name: "Show me" })).toBeNull();
  const video = loadMetadata(container);
  expect(screen.getByRole("button", { name: "Ball contact" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Plant foot: Plant foot too far" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show me" }));
  expect(video.currentTime).toBe(4);
});

it("skips malformed and past-the-end timestamps and drops the jump button", async () => {
  const imp = (issue: string, timestamp: string) => ({ phase: "Strike", issue, fix: "f", proComparison: "c", timestamp });
  const outcome = okOutcome({
    contactAt: "0:2",
    improvements: [imp("Late swing", "1:05"), imp("Bad plant", ""), imp("Leaning back", "0:07")],
  });
  const { id } = await saveAnalysis(outcome, { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: "Fix this first" });
  loadMetadata(container);
  expect(screen.getAllByText("Late swing")[0]).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Show me" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Ball contact" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Strike: Late swing" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Strike: Bad plant" })).toBeNull();
  expect(screen.getByRole("button", { name: "Strike: Leaning back" })).toBeInTheDocument();
});

it("shows the delta against the previous analysis of the same technique", async () => {
  await saveAnalysis(okOutcome({ overallScore: 66 }));
  const { id } = await saveAnalysis(okOutcome({ overallScore: 72 }));
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("+6")).toBeInTheDocument();
});

it("shows no delta for the first analysis and no measured rows when measurements are absent", async () => {
  const { id } = await saveAnalysis(okOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("72");
  expect(screen.queryByText(/^(\+|-|±)\d/)).toBeNull();
  expect(screen.getByRole("button", { name: "Body mechanics" })).toBeInTheDocument();
  expect(screen.queryByText("Tracking")).toBeNull();
});

it("shows every analysis field once the sections are open", async () => {
  const outcome = okOutcome(
    {
      summary: "Summary text here.",
      confidenceReason: "Reason for confidence.",
      insufficientEvidence: true,
      checklistItemsVisible: 2,
      timingAnalysis: { observation: "Timing observation.", score: 61, tip: "Timing tip." },
      ballContact: { zone: "Lower half", surface: "Instep", quality: "glancing", score: 58, feedback: "Contact feedback." },
      spaceAwareness: { headPosition: "mixed", score: 57, observation: "Space observation.", tip: "Space tip." },
      bodyMechanics: { bodyLean: "Lean text.", hipRotation: "Hip text.", armPosition: "Arm text.", headPosition: "Head text." },
      keyDeltas: ["Delta one."],
      replayCues: [{ timestamp: "0:03", label: "Cue label", observation: "Cue observation.", tip: "Cue tip." }],
    },
    { matchedProId: "messi_curl", measurements: measurements() },
  );
  const { id } = await saveAnalysis(outcome, { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText(/Closest to Lionel Messi/);
  for (const name of SECTIONS) fireEvent.click(screen.getByRole("button", { name }));
  const texts = [
    "Summary text here.",
    "Reason for confidence.",
    "Limited visibility: some checkpoints weren't visible.",
    "Cue label",
    "Cue observation.",
    "Cue tip.",
    "Timing observation.",
    "Timing tip.",
    "61",
    "Lower half",
    "Instep",
    "Glancing",
    "58",
    "Contact feedback.",
    "Mixed",
    "57",
    "Space observation.",
    "Space tip.",
    "Lean text.",
    "Hip text.",
    "Arm text.",
    "Head text.",
    "Differences from Messi",
    "Delta one.",
    "Head still like the pro",
    "Good balance",
    "Pro plants close",
    "40 of 50 frames",
    "Relax your ankle.",
    "Film from the side.",
    "3x10",
  ];
  for (const t of texts) expect(screen.getAllByText(t)[0]).toBeVisible();
  expect(screen.getAllByText("0:03")[0]).toBeVisible();

  const video = loadMetadata(container);
  const cueButton = screen.getByRole("button", { name: "Show me 0:03" });
  fireEvent.click(cueButton);
  expect(video.currentTime).toBe(3);
});

it("drops the cue jump button when the cue timestamp is unusable", async () => {
  const cue = (timestamp: string, label: string) => ({ timestamp, label, observation: "o", tip: "t" });
  const { id } = await saveAnalysis(okOutcome({ replayCues: [cue("1:05", "Late"), cue("0:2", "Bad")] }), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("72");
  loadMetadata(container);
  fireEvent.click(screen.getByRole("button", { name: "Replay moments" }));
  expect(screen.getByText("Late")).toBeVisible();
  expect(screen.queryByRole("button", { name: /^Show me 1:05|^Show me 0:2/ })).toBeNull();
});

it("still shows the analysis when the pro or clip lookup fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { id } = await saveAnalysis(full(), { video: true });
  vi.spyOn(store.videos, "get").mockRejectedValue(new Error("read failed"));
  const loadPros = vi.fn().mockRejectedValue(new Error("chunk failed"));
  render(<ResultsView id={id} storeP={storeP} loadPros={loadPros} />);
  expect(await screen.findByText("72")).toBeInTheDocument();
  expect(loadPros).toHaveBeenCalled();
  expect(screen.queryByText("This analysis doesn't exist.")).toBeNull();
  expect(screen.queryByText(/Closest to/)).toBeNull();
  expect(screen.getByText("This clip is no longer stored.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "All fixes and strengths" })).toBeInTheDocument();
});

it("reloads when the id changes", async () => {
  const a = await saveAnalysis(okOutcome({ overallScore: 50 }));
  const b = await saveAnalysis(okOutcome({ overallScore: 90 }));
  const { rerender } = render(<ResultsView id={a.id} storeP={storeP} />);
  expect(await screen.findByText("50")).toBeInTheDocument();
  rerender(<ResultsView id={b.id} storeP={storeP} />);
  expect(await screen.findByText("90")).toBeInTheDocument();
  expect(screen.queryByText("50")).toBeNull();
});

it("shows the refilm card first and reveals the analysis on request", async () => {
  const { id } = await saveAnalysis(refilmOutcome(), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByRole("heading", { name: "We couldn't see enough" })).toBeInTheDocument();
  expect(screen.getByText("The ball was out of frame.")).toBeInTheDocument();
  expect(screen.getByText("Hold the phone still")).toBeInTheDocument();
  expect(screen.queryByText("Fifth tip")).toBeNull();
  expect(screen.getByRole("link", { name: "Film again" })).toHaveAttribute("href", `/analyze?technique=${TECH}`);
  expect(screen.queryByText("72")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Fix this first" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Show the analysis anyway" }));
  const score = screen.getByText("72");
  before(screen.getByRole("heading", { name: "We couldn't see enough" }), score);
  expect(screen.getByRole("heading", { name: "Fix this first" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Show the analysis anyway" })).toBeNull();
});

it("notes an evicted clip instead of showing the player", async () => {
  const { id, videoId } = await saveAnalysis(full(), { video: true });
  await store.videos.remove(videoId!);
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("This clip is no longer stored.")).toBeInTheDocument();
  expect(container.querySelector("video")).toBeNull();
  expect(screen.getByRole("heading", { name: "Fix this first" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Show me" })).toBeNull();
});

it("renders a legacy record with score, phases and strengths only", async () => {
  const { id } = await saveAnalysis(
    { score: 64, date: "Mar 10", phaseScores: { Strike: 60 }, strengths: ["Calm on the ball"] },
    { legacy: true },
  );
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("64")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Phase scores" }));
  expect(screen.getByText("Strike")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Strengths" }));
  expect(screen.getByText("Calm on the ball")).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Fix this first" })).toBeNull();
  expect(screen.queryByText("This clip is no longer stored.")).toBeNull();
  expect(container.querySelector("video")).toBeNull();
});

it("says so when the analysis does not exist", async () => {
  render(<ResultsView id="nope" storeP={storeP} />);
  expect(await screen.findByText("This analysis doesn't exist.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to Train" })).toHaveAttribute("href", "/");
});

it("shows the storage message when the store cannot open", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(<ResultsView id="a1" storeP={Promise.reject(new Error("no idb"))} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_UNAVAILABLE);
});

it("revokes the clip URL on unmount", async () => {
  const { id } = await saveAnalysis(okOutcome(), { video: true });
  const { unmount } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("72");
  expect(createObjectURL).toHaveBeenCalledTimes(1);
  unmount();
  await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:clip"));
});

it("shows a quiet new-badge line under the score and ignores unknown ids", async () => {
  const { id } = await saveAnalysis(full());
  render(<ResultsView id={id} storeP={storeP} badges="finisher,nope,sniper" />);
  expect(await screen.findByText("New badge: Clinical finisher, Top corner sniper")).toBeInTheDocument();
});

it("shows no badge line without or with only unknown badges", async () => {
  const { id } = await saveAnalysis(full());
  render(<ResultsView id={id} storeP={storeP} badges="nope" />);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByText(/New badge/)).toBeNull();
});

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

it("asks before deleting, deletes on confirm and goes to the technique page", async () => {
  push.mockClear();
  const { id, videoId } = await saveAnalysis(full(), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  expect(screen.getByText("Delete this session? This can't be undone.")).toBeInTheDocument();
  expect(await store.analyses.get(id)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith(`/technique/${TECH}`));
  expect(await store.analyses.get(id)).toBeUndefined();
  expect(await store.videos.get(videoId!)).toBeUndefined();
});

it("keeps the session when the delete is cancelled", async () => {
  push.mockClear();
  const { id } = await saveAnalysis(full());
  render(<ResultsView id={id} storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByText(/This can't be undone/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete this session" })).toBeInTheDocument();
  expect(await store.analyses.get(id)).toBeDefined();
  expect(push).not.toHaveBeenCalled();
});

it("shows an error and logs it when the delete fails", async () => {
  push.mockClear();
  const { id } = await saveAnalysis(full());
  render(<ResultsView id={id} storeP={storeP} />);
  vi.spyOn(store.analyses, "remove").mockRejectedValueOnce(new Error("boom"));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Couldn't delete the session.")).toBeInTheDocument();
  expect(push).not.toHaveBeenCalled();
  expect((await store.crashLog.list())[0]?.message).toContain("boom");
});

it("moves focus to Cancel when the confirm opens and back when it closes", async () => {
  const { id } = await saveAnalysis(full());
  render(<ResultsView id={id} storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Delete this session" })).toHaveFocus();
});

it("shows the missing view for a deleted session", async () => {
  const { id } = await saveAnalysis(full());
  await store.analyses.remove(id);
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("This analysis doesn't exist.")).toBeInTheDocument();
});

it("recomputes technique best and latest after the newest record is removed", async () => {
  const mk = (score: number) =>
    store.analyses.put({ mode: "single", techniqueId: TECH, level: "intermediate", result: { score }, legacy: true });
  await mk(60);
  await new Promise((r) => setTimeout(r, 3));
  await mk(90);
  await new Promise((r) => setTimeout(r, 3));
  const newest = await mk(70);
  let stats = techniqueStats(await store.analyses.list()).get(TECH)!;
  expect([stats.best, stats.latest]).toEqual([90, 70]);
  await store.analyses.remove(newest.id);
  stats = techniqueStats(await store.analyses.list()).get(TECH)!;
  expect([stats.best, stats.latest, stats.count]).toEqual([90, 90, 2]);
});

it("puts the score before the missing-clip note", async () => {
  const { id } = await saveAnalysis(full());
  render(<ResultsView id={id} storeP={storeP} />);
  before(await screen.findByText("72"), screen.getByText("This clip is no longer stored."));
});
