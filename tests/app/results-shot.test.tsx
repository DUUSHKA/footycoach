import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import type { StoredShotResult } from "@/lib/engine/shot/result";
import { keeperOutcomes } from "@/lib/shot/keeper";
import { SHOT_ID } from "@/lib/shot/ids";
import { shotSpeed } from "@/lib/shot/speed";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { shotOk, shotRefilm } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;

beforeEach(async () => {
  store = createStore(await openDb(`results-shot-${n++}`));
  storeP = Promise.resolve(store);
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:clip"), revokeObjectURL: vi.fn() });
});

afterEach(() => vi.restoreAllMocks());

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

async function save(result: unknown, opts: { video?: boolean } = {}) {
  let videoId: string | undefined;
  if (opts.video) {
    const v = await store.videos.save(new Blob([new Uint8Array(4)], { type: "video/mp4" }), { durationSec: 9 });
    if (v.ok) videoId = v.id;
  }
  const rec = await store.analyses.put({
    mode: "shot",
    techniqueId: SHOT_ID,
    level: "intermediate",
    result,
    ...(videoId ? { videoId } : {}),
  });
  return rec.id;
}

function loadMetadata(container: HTMLElement, seconds = 9) {
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { value: seconds, configurable: true });
  Object.defineProperty(video, "readyState", { value: 1, configurable: true });
  video.pause = vi.fn();
  fireEvent.loadedMetadata(video);
  return video;
}

const before = (a: Element, b: Element) =>
  expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

const GRID = "Where the shot went";
const grid = () => screen.getByRole("group", { name: GRID });
const keeperRows = () => within(screen.getByRole("list", { name: "Keeper levels" })).getAllByRole("listitem");
const chances = () => keeperRows().map((r) => r.querySelector("[data-chance]")!.textContent);
const storedShot = async (id: string) => ((await store.analyses.get(id))!.result as { result: StoredShotResult }).result;

function expectedChances(zone: StoredShotResult["zone"], contactTime: string, arrivalTime: string) {
  const speed = shotSpeed({ distanceM: 16.5, contactTime, arrivalTime, slowMoFactor: null, power: 8 });
  return keeperOutcomes({ zone, speedMps: speed.mps, distanceM: 16.5, mode: "openplay" }).map((k) => `${k.goalChance}%`);
}

it("renders the shot view in order with every field on screen", async () => {
  const id = await save(shotOk({ penalty: { style: "placed", composure: 66, note: "Calm" } }), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} badges="finisher" />);
  const goal = await screen.findByRole("group", { name: GRID });
  expect(screen.getByRole("heading", { level: 1, name: "Shot" })).toBeInTheDocument();
  const order = [
    container.querySelector("video")!,
    screen.getByText("Open play"),
    goal,
    screen.getByText("62 mph · 99 km/h"),
    screen.getByRole("list", { name: "Keeper levels" }),
    screen.getByText("74"),
    screen.getByRole("button", { name: "Technique" }),
    screen.getByRole("button", { name: "Flight" }),
    screen.getByRole("button", { name: "Penalty" }),
    screen.getByRole("button", { name: "Tips" }),
    screen.getByRole("button", { name: "Delete this session" }),
  ];
  order.slice(1).forEach((el, i) => before(order[i], el));
  for (const t of ["18 yd · 16 m", "Set up", "Measured", "81% confidence", "Goal and ball in frame throughout", "A well-struck shot into the top corner.", "New badge: Clinical finisher", "Seen from the net moving"]) {
    expect(screen.getByText(t)).toBeVisible();
  }
  expect(screen.queryByText("Add the distance for a measured speed")).toBeNull();
  expect(within(goal).getByRole("button", { name: "Top right" })).toHaveAttribute("aria-pressed", "true");
  expect(within(goal).getByRole("button", { name: "Top left" })).toHaveAttribute("aria-pressed", "false");
  expect(within(goal).getAllByRole("button")).toHaveLength(12);
  for (const name of ["Missed left", "Missed high", "Missed right"]) expect(within(goal).getByRole("button", { name })).toBeInTheDocument();

  expect(keeperRows().map((r) => within(r).getByText(/./, { selector: "[data-label]" }).textContent)).toEqual([
    "Sunday league", "Amateur", "Semi-pro", "Professional", "World class", "Elite keeper",
  ]);
  expect(chances()).toEqual(expectedChances("TR", "0:02.1", "0:02.7"));
  for (const r of keeperRows()) expect(r.querySelector("[data-verdict]")!.textContent).toMatch(/^(Goal|Likely goal|Close call|Likely save|Saved)$/);

  for (const s of ["Technique", "Flight", "Penalty", "Tips"]) fireEvent.click(screen.getByRole("button", { name: s }));
  for (const t of [
    "Angled run-up of four steps", "Plant foot beside the ball", "Struck with the instep", "Landed on the kicking foot",
    "Leaned slightly over the ball", "Curling left", "Moderate", "8/10", "Placed", "66", "Calm", "Lock the ankle",
    "Strike through the middle of the ball", "Add more dip by striking higher on the ball.",
  ]) {
    expect(screen.getByText(t)).toBeVisible();
  }
  expect(screen.queryByRole("button", { name: "Free kick" })).toBeNull();
});

it("shows contact and arrival markers on the clip", async () => {
  const id = await save(shotOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("group", { name: GRID });
  const video = loadMetadata(container);
  fireEvent.click(screen.getByRole("button", { name: "Arrival" }));
  expect(video.currentTime).toBeCloseTo(2.7);
  expect(screen.getByRole("button", { name: "Contact" })).toBeInTheDocument();
});

it("recomputes the verdicts when a zone is tapped and keeps it across a reload", async () => {
  const id = await save(shotOk(), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("group", { name: GRID });
  const before = chances();
  fireEvent.click(within(grid()).getByRole("button", { name: "Middle centre" }));
  expect(within(grid()).getByRole("button", { name: "Middle centre" })).toHaveAttribute("aria-pressed", "true");
  expect(within(grid()).getByRole("button", { name: "Top right" })).toHaveAttribute("aria-pressed", "false");
  const after = expectedChances("MC", "0:02.1", "0:02.7");
  expect(after).not.toEqual(before);
  expect(chances()).toEqual(after);
  await vi.waitFor(async () => expect((await storedShot(id)).corrections).toEqual({ zone: "MC" }));
  expect((await storedShot(id)).zone).toBe("TR");
  const rec = (await store.analyses.get(id))!;
  expect(rec.userId).toBe("local");
  expect(rec.schemaVersion).toBe(1);

  cleanup();
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("group", { name: GRID });
  expect(within(grid()).getByRole("button", { name: "Middle centre" })).toHaveAttribute("aria-pressed", "true");
  expect(chances()).toEqual(after);
});

it("gives every keeper a miss when a missed zone is tapped", async () => {
  const id = await save(shotOk());
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("group", { name: GRID });
  fireEvent.click(within(grid()).getByRole("button", { name: "Missed high" }));
  expect(chances()).toEqual(Array(6).fill("0%"));
  for (const r of keeperRows()) expect(r.querySelector("[data-verdict]")!.textContent).toBe("Missed");
});

it("sets the contact at the current time, changing a measured speed", async () => {
  const id = await save(shotOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("62 mph · 99 km/h");
  const video = loadMetadata(container);
  video.currentTime = 2.2;
  fireEvent.click(screen.getByRole("button", { name: "Set contact here" }));
  // 16.5 m in 0.5 s = 33 m/s.
  expect(screen.getByText("74 mph · 119 km/h")).toBeInTheDocument();
  expect(screen.getByText("Measured")).toBeInTheDocument();
  expect(chances()).toEqual(expectedChances("TR", "0:02.2", "0:02.7"));
  await vi.waitFor(async () => expect((await storedShot(id)).corrections).toEqual({ contactTime: "0:02.2" }));
});

it("pauses the video before setting a time", async () => {
  const id = await save(shotOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("62 mph · 99 km/h");
  const video = loadMetadata(container);
  video.currentTime = 2.2;
  fireEvent.click(screen.getByRole("button", { name: "Set contact here" }));
  expect(video.pause).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Set arrival here" }));
  expect(video.pause).toHaveBeenCalledTimes(2);
});

it("does nothing when the video has no data yet", async () => {
  const id = await save(shotOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("62 mph · 99 km/h");
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "readyState", { value: 0, configurable: true });
  video.pause = vi.fn();
  fireEvent.click(screen.getByRole("button", { name: "Set contact here" }));
  fireEvent.click(screen.getByRole("button", { name: "Set arrival here" }));
  expect(video.pause).not.toHaveBeenCalled();
  expect(screen.getByText("62 mph · 99 km/h")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reset to the analysis" })).toBeNull();
  await new Promise((r) => setTimeout(r, 20));
  expect((await storedShot(id)).corrections).toBeUndefined();
});

it("does not carry corrections over to another record", async () => {
  const a = await save(shotOk());
  const b = await save(shotOk({ zone: "BL" }));
  const { rerender } = render(<ResultsView id={a} storeP={storeP} />);
  await screen.findByRole("group", { name: GRID });
  fireEvent.click(within(grid()).getByRole("button", { name: "Missed high" }));
  rerender(<ResultsView id={b} storeP={storeP} />);
  await vi.waitFor(() =>
    expect(within(grid()).getByRole("button", { name: "Bottom left" })).toHaveAttribute("aria-pressed", "true"),
  );
  expect(screen.queryByRole("button", { name: "Reset to the analysis" })).toBeNull();
});

it("falls back to the estimate when the arrival is set before the contact", async () => {
  const id = await save(shotOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByText("62 mph · 99 km/h");
  const video = loadMetadata(container);
  video.currentTime = 1;
  fireEvent.click(screen.getByRole("button", { name: "Set arrival here" }));
  expect(screen.getByText("77 mph · 124 km/h")).toBeInTheDocument();
  expect(screen.getByText("Estimated from power")).toBeInTheDocument();
  expect(chances()).toEqual(expectedChances("TR", "0:02.1", "0:01.0"));
});

it("resets to the analysis, restoring the model values", async () => {
  const id = await save(shotOk({ corrections: { zone: "BL", contactTime: "0:02.2" } }), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("group", { name: GRID });
  expect(within(grid()).getByRole("button", { name: "Bottom left" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("74 mph · 119 km/h")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset to the analysis" }));
  expect(within(grid()).getByRole("button", { name: "Top right" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("62 mph · 99 km/h")).toBeInTheDocument();
  expect(chances()).toEqual(expectedChances("TR", "0:02.1", "0:02.7"));
  expect(screen.queryByRole("button", { name: "Reset to the analysis" })).toBeNull();
  await vi.waitFor(async () => expect((await storedShot(id)).corrections).toBeUndefined());
});

it("shows the estimated-speed hint only without a distance", async () => {
  const id = await save(shotOk({ distanceM: null }));
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("Add the distance for a measured speed")).toBeInTheDocument();
  expect(screen.getByText("Distance not given")).toBeInTheDocument();
  expect(screen.getByText("Estimated from power")).toBeInTheDocument();
});

it("shows the cap flag on a capped speed", async () => {
  const id = await save(shotOk({ arrivalTime: "0:02.4" }));
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("Check the contact and arrival times.")).toBeInTheDocument();
  expect(screen.getByText("90 mph · 145 km/h")).toBeInTheDocument();
});

it("hides the time buttons and notes a missing clip", async () => {
  const id = await save(shotOk());
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("This clip is no longer stored.")).toBeInTheDocument();
  expect(container.querySelector("video")).toBeNull();
  expect(screen.queryByRole("button", { name: "Set contact here" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Set arrival here" })).toBeNull();
});

it("shows the refilm card first with a shot film-again link", async () => {
  const id = await save(shotRefilm(), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  const heading = await screen.findByRole("heading", { name: "We couldn't see enough" });
  expect(screen.getByRole("link", { name: "Film again" })).toHaveAttribute("href", "/analyze?mode=shot");
  expect(screen.queryByRole("group", { name: GRID })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show the analysis anyway" }));
  before(heading, screen.getByRole("group", { name: GRID }));
});

it("never renders the single view, coach, share or pro lookup for a shot record", async () => {
  const loadPros = vi.fn();
  const id = await save(shotOk(), { video: true });
  render(<ResultsView id={id} storeP={storeP} loadPros={loadPros} />);
  await screen.findByRole("group", { name: GRID });
  expect(loadPros).not.toHaveBeenCalled();
  expect(screen.queryByRole("heading", { name: "Fix this first" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Ask your coach" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^(Share|Preparing…)$/ })).toBeNull();
  expect(screen.queryByText(/Closest to/)).toBeNull();
});

it("deletes a shot session after confirming and goes to Progress", async () => {
  push.mockClear();
  const id = await save(shotOk());
  render(<ResultsView id={id} storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/progress"));
  expect(await store.analyses.get(id)).toBeUndefined();
});
