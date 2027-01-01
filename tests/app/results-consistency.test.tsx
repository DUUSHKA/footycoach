import "fake-indexeddb/auto";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { Mode } from "@/lib/store/types";
import { consistency, consistencyOk, consistencyRefilm, okOutcome, single } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;

beforeEach(async () => {
  store = createStore(await openDb(`results-consistency-${n++}`));
  storeP = Promise.resolve(store);
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:clip"), revokeObjectURL: vi.fn() });
});

afterEach(() => vi.restoreAllMocks());

const TECH = "inside_foot_curl";

async function save(result: unknown, opts: { video?: boolean; mode?: Mode } = {}) {
  let videoId: string | undefined;
  if (opts.video) {
    const v = await store.videos.save(new Blob([new Uint8Array(4)], { type: "video/mp4" }), { durationSec: 9 });
    if (v.ok) videoId = v.id;
  }
  const rec = await store.analyses.put({
    mode: opts.mode ?? "consistency",
    techniqueId: TECH,
    level: "intermediate",
    result,
    ...(videoId ? { videoId } : {}),
  });
  return rec.id;
}

function loadMetadata(container: HTMLElement, seconds = 9) {
  const video = container.querySelector("video") as HTMLVideoElement;
  Object.defineProperty(video, "duration", { value: seconds, configurable: true });
  fireEvent.loadedMetadata(video);
  return video;
}

const before = (a: Element, b: Element) =>
  expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

const SECTIONS = ["What varies and what stays solid"];

it("renders the consistency view in order with every field on screen", async () => {
  const id = await save(consistencyOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  const verdict = await screen.findByRole("heading", { name: "Coach's verdict" });
  const list = screen.getByRole("list", { name: "Reps" });
  const order = [container.querySelector("video")!, screen.getByText("69"), screen.getByRole("heading", { name: "Fix this first" }), screen.getByRole("heading", { name: "Practise this" }), verdict, list, ...SECTIONS.map((name) => screen.getByRole("button", { name }))];
  order.slice(1).forEach((el, i) => before(order[i], el));
  for (const name of SECTIONS) {
    expect(screen.getByRole("button", { name })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name }));
  }
  const texts = [
    "Session score",
    "Consistency 68 · Fairly consistent",
    "78% confidence",
    "All reps in frame",
    "3 reps detected",
    "Same shape, the plant wanders.",
    "The plant foot moves when you rush.",
    "Plant foot distance",
    "Head over the ball",
    "Your plant foot landed wide on rep 3",
    "Land it level with the ball",
    "Gate plants",
    "Plant between two cones",
    "4x8",
    "Slow the run-up.",
  ];
  for (const t of texts) expect(screen.getByText(t)).toBeVisible();
  const items = within(list).getAllByRole("listitem");
  expect(items).toHaveLength(3);
  const rep = consistency().reps;
  const qualities = ["Decent", "Clean", "Rough"];
  items.forEach((item, i) => {
    expect(within(item).getByRole("heading", { name: new RegExp(`^Rep ${i + 1}`) })).toBeInTheDocument();
    expect(within(item).getByText(String(rep[i].score))).toBeInTheDocument();
    expect(within(item).getByText(qualities[i])).toBeInTheDocument();
    expect(within(item).getByText(rep[i].keyObservation)).toBeInTheDocument();
    expect(within(item).getByText(`${rep[i].startTime}–${rep[i].endTime}`)).toBeInTheDocument();
  });
  expect(within(items[0]).queryByText(/^(Best|Weakest)$/)).toBeNull();
  expect(within(items[1]).getByText("Best")).toBeInTheDocument();
  expect(within(items[2]).getByText("Weakest")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Film again" })).toBeNull();
  expect(screen.queryByText(/Closest to/)).toBeNull();
});

it("shows rep markers and seeks to the rep start, skipping unusable times", async () => {
  const reps = consistency().reps;
  const bad = [reps[0], { ...reps[1], startTime: "0:12.0" }, { ...reps[2], startTime: "later" }];
  const id = await save(consistencyOk({ reps: bad }), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: "Coach's verdict" });
  expect(screen.queryByRole("button", { name: /^Show me/ })).toBeNull();
  const video = loadMetadata(container);
  expect(screen.getByRole("button", { name: "Rep 1" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Rep 2" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Rep 3" })).toBeNull();
  expect(screen.getAllByRole("button", { name: /^Show me/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Show me rep 1" }));
  expect(video.currentTime).toBe(1);
});

it("marks the weakest rep as a fix marker", async () => {
  const id = await save(consistencyOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: "Coach's verdict" });
  loadMetadata(container);
  expect(screen.getByRole("button", { name: "Rep 3" }).className).toMatch(/fix/);
  expect(screen.getByRole("button", { name: "Rep 2" }).className).not.toMatch(/fix/);
  fireEvent.click(screen.getByRole("button", { name: "Show me rep 3" }));
  expect((container.querySelector("video") as HTMLVideoElement).currentTime).toBe(5);
  // The fix card jumps to the same weakest rep.
  fireEvent.click(screen.getByRole("button", { name: "Show me rep 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Show me" }));
  expect((container.querySelector("video") as HTMLVideoElement).currentTime).toBe(5);
});

it("compares with the previous consistency session, not a newer single one", async () => {
  await save(consistencyOk({ consistencyScore: 30, sessionScore: 61 }));
  await save(okOutcome({ overallScore: 90 }), { mode: "single" });
  const id = await save(consistencyOk());
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("+8")).toBeInTheDocument();
});

it("skips a repless refilm session when comparing", async () => {
  await save(consistencyOk({ consistencyScore: 30, sessionScore: 61 }));
  await save({ status: "refilm", reason: "r", filmingTips: ["t"], result: consistency({ reps: [], repsDetected: 0, consistencyScore: 10, sessionScore: 0 }) });
  const id = await save(consistencyOk());
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("+8")).toBeInTheDocument();
});

it("shows 1 rep detected in the singular", async () => {
  const id = await save(consistencyOk({ reps: consistency().reps.slice(0, 1), repsDetected: 1, bestRep: 1, worstRep: 1 }));
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("1 rep detected")).toBeInTheDocument();
});

it("compares a single analysis with the previous single one, skipping consistency sessions", async () => {
  await save(okOutcome({ overallScore: 66 }), { mode: "single" });
  await save(consistencyOk({ sessionScore: 20 }));
  const id = await save(okOutcome({ overallScore: 72 }), { mode: "single" });
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("+6")).toBeInTheDocument();
});

it("shows the refilm card first with a consistency film-again link", async () => {
  const id = await save(consistencyRefilm(), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByRole("heading", { name: "We couldn't see enough" })).toBeInTheDocument();
  expect(screen.getByText("The reps were hard to tell apart.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Film again" })).toHaveAttribute(
    "href",
    `/analyze?technique=${TECH}&mode=consistency`,
  );
  expect(screen.queryByRole("heading", { name: "Coach's verdict" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show the analysis anyway" }));
  before(screen.getByRole("heading", { name: "We couldn't see enough" }), screen.getByText("69"));
  expect(screen.getByRole("heading", { name: "Coach's verdict" })).toBeInTheDocument();
});

it("notes an evicted clip and offers no jump buttons", async () => {
  const id = await save(consistencyOk());
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("This clip is no longer stored.")).toBeInTheDocument();
  expect(container.querySelector("video")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Show me/ })).toBeNull();
});

it("leaves out the varies and solid section when both lists are empty", async () => {
  const id = await save(consistencyOk({ whatVaries: [], whatStaysSolid: [] }));
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: "Coach's verdict" });
  expect(screen.queryByRole("button", { name: "What varies and what stays solid" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Practise this" })).toBeInTheDocument();
});

it("shows the new-badge line on a consistency result", async () => {
  const id = await save(consistencyOk());
  render(<ResultsView id={id} storeP={storeP} badges="finisher" />);
  expect(await screen.findByText("New badge: Clinical finisher")).toBeInTheDocument();
});

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

it("deletes a consistency session after confirming", async () => {
  push.mockClear();
  const id = await save(consistencyOk());
  render(<ResultsView id={id} storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith(`/technique/${TECH}`));
  expect(await store.analyses.get(id)).toBeUndefined();
});

it("compares with the older scored single session when an unscored refilm sits between", async () => {
  await save(okOutcome({ overallScore: 66 }), { mode: "single" });
  await save({ status: "refilm", reason: "r", filmingTips: ["t"], result: single({ overallScore: 0 }) }, { mode: "single" });
  const id = await save(okOutcome({ overallScore: 72 }), { mode: "single" });
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("+6")).toBeInTheDocument();
});
