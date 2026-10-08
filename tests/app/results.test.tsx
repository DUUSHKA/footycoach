import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import type { AnalysisOutcome } from "@/lib/engine/result";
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
    screen.getByRole("button", { name: "Phase scores" }),
    screen.getByRole("button", { name: "All fixes and strengths" }),
    screen.getByRole("button", { name: "Measured body mechanics" }),
    screen.getByRole("button", { name: "Drill and path to 90+" }),
  ];
  order.slice(1).forEach((el, i) => before(order[i], el));
  for (const name of ["Phase scores", "All fixes and strengths", "Measured body mechanics", "Drill and path to 90+"]) {
    expect(screen.getByRole("button", { name })).toHaveAttribute("aria-expanded", "false");
  }
  expect(screen.getByText("Intermediate level")).toBeInTheDocument();
  expect(screen.getByText("80% confidence")).toBeInTheDocument();
  expect(screen.getAllByText("Plant foot too far")).toHaveLength(2);
  expect(screen.getByText("1.3 × shoulder width")).toBeInTheDocument();
  expect(screen.getByText("40 of 50 frames")).toBeInTheDocument();
  expect(screen.getByText("Wall curls")).toBeInTheDocument();
  expect(screen.getByText("More hip drive.")).toBeInTheDocument();
  expect(screen.queryByText(/Ask your coach/)).toBeNull();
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

it("shows no delta for the first analysis and hides measurements when absent", async () => {
  const { id } = await saveAnalysis(okOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("72");
  expect(screen.queryByText(/^(\+|-|±)\d/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Measured body mechanics" })).toBeNull();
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
  expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/");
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
