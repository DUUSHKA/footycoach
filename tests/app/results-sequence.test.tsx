import "fake-indexeddb/auto";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { sequence, sequenceOk, sequenceRefilm } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;

beforeEach(async () => {
  store = createStore(await openDb(`results-sequence-${n++}`));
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
    mode: "sequence",
    techniqueId: SEQUENCE_ID,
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

const SUMMARY = "Coach's summary";
const STRENGTHS = "Strengths and what to improve";

it("renders the sequence view in order with every field on screen", async () => {
  const id = await save(sequenceOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  const summary = await screen.findByRole("heading", { name: SUMMARY });
  expect(screen.getByRole("heading", { level: 1, name: "Sequence" })).toBeInTheDocument();
  const list = screen.getByRole("list", { name: "Techniques" });
  const transitions = screen.getByRole("list", { name: "Transitions" });
  const toggle = screen.getByRole("button", { name: STRENGTHS });
  const order = [
    container.querySelector("video")!,
    screen.getByText("64"),
    summary,
    list,
    transitions,
    toggle,
    screen.getByRole("button", { name: "Delete this session" }),
  ];
  order.slice(1).forEach((el, i) => before(order[i], el));
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  const texts = [
    "Competent",
    "82% confidence",
    "Whole body in frame",
    "A solid run of three moves.",
    "The chain holds together until the last link.",
    "Clean first touch",
    "Keep the tempo up",
  ];
  for (const t of texts) expect(screen.getByText(t)).toBeVisible();
  expect(screen.queryByText(/^[+-]\d/)).toBeNull();

  const items = within(list).getAllByRole("listitem");
  expect(items).toHaveLength(3);
  const skills = sequence().skills;
  const names = ["🌀 Inside Foot Curl", "👤 Shoulder Drop", "💥 Driven Curl"];
  const qualities = ["Clean", "Rough", "Decent"];
  items.forEach((item, i) => {
    expect(within(item).getByRole("heading", { name: `${i + 1}. ${names[i]}` })).toBeInTheDocument();
    expect(within(item).getByText(`${skills[i].startTime} – ${skills[i].endTime}`)).toBeInTheDocument();
    expect(within(item).getByText(String(skills[i].score))).toBeInTheDocument();
    expect(within(item).getByText(qualities[i])).toBeInTheDocument();
    expect(within(item).getByText(skills[i].keyObservation)).toBeInTheDocument();
    expect(within(item).getByText(skills[i].improvement)).toBeInTheDocument();
    for (const p of ["Approach", "Execution", "Follow-through", "Body shape", "Timing"]) {
      expect(within(item).getByText(p)).toBeInTheDocument();
    }
    expect(within(item).getByRole("link", { name: /Analyse this on its own/ })).toHaveAttribute(
      "href",
      `/analyze?technique=${skills[i].techniqueId}`,
    );
  });

  const rows = within(transitions).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(within(rows[0]).getByText("Inside Foot Curl → Shoulder Drop")).toBeInTheDocument();
  expect(within(rows[0]).getByText("Smooth")).toBeInTheDocument();
  expect(within(rows[0]).getByText("71")).toBeInTheDocument();
  expect(within(rows[0]).getByText("Quick reset after the curl")).toBeInTheDocument();
  expect(within(rows[1]).getByText("Shoulder Drop → Driven Curl")).toBeInTheDocument();
  expect(within(rows[1]).getByText("Hesitant")).toBeInTheDocument();
});

it("shows usable technique markers only and seeks to the technique start", async () => {
  const skills = sequence().skills;
  const bad = [skills[0], { ...skills[1], startTime: "0:12.0", endTime: "0:13.0" }, { ...skills[2], endTime: "0:04.0" }];
  const id = await save(sequenceOk({ skills: bad }), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: SUMMARY });
  expect(screen.queryByRole("button", { name: /^Show me/ })).toBeNull();
  const video = loadMetadata(container);
  expect(screen.getByRole("button", { name: "Inside Foot Curl" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Shoulder Drop" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Driven Curl" })).toBeNull();
  expect(screen.getAllByRole("button", { name: /^Show me/ })).toHaveLength(1);
  expect(within(screen.getByRole("list", { name: "Techniques" })).getAllByRole("listitem")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Show me Inside Foot Curl" }));
  expect(video.currentTime).toBe(1);
});

it("marks the weakest technique as a fix marker", async () => {
  const id = await save(sequenceOk(), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: SUMMARY });
  const video = loadMetadata(container);
  expect(screen.getByRole("button", { name: "Shoulder Drop" }).className).toMatch(/fix/);
  expect(screen.getByRole("button", { name: "Driven Curl" }).className).not.toMatch(/fix/);
  fireEvent.click(screen.getByRole("button", { name: "Show me Driven Curl" }));
  expect(video.currentTime).toBe(5);
});

it("gives a single detected technique a contact marker, not a fix", async () => {
  const id = await save(sequenceOk({ skills: sequence().skills.slice(0, 1), transitions: [] }), { video: true });
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: SUMMARY });
  loadMetadata(container);
  expect(screen.getByRole("button", { name: "Inside Foot Curl" }).className).not.toMatch(/fix/);
});

it("hides the transitions list when there are none", async () => {
  const id = await save(sequenceOk({ skills: sequence().skills.slice(0, 1), transitions: [] }));
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { name: SUMMARY });
  expect(screen.queryByRole("list", { name: "Transitions" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Transitions" })).toBeNull();
});

it("shows the refilm card first with a sequence film-again link", async () => {
  const id = await save(sequenceRefilm(), { video: true });
  render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByRole("heading", { name: "We couldn't see enough" })).toBeInTheDocument();
  expect(screen.getByText("The ball left the frame.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Film again" })).toHaveAttribute("href", "/analyze?mode=sequence");
  expect(screen.queryByRole("heading", { name: SUMMARY })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show the analysis anyway" }));
  before(screen.getByRole("heading", { name: "We couldn't see enough" }), screen.getByText("64"));
  expect(screen.getByRole("heading", { name: SUMMARY })).toBeInTheDocument();
});

it("notes an evicted clip and offers no jump buttons", async () => {
  const id = await save(sequenceOk());
  const { container } = render(<ResultsView id={id} storeP={storeP} />);
  expect(await screen.findByText("This clip is no longer stored.")).toBeInTheDocument();
  expect(container.querySelector("video")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Show me/ })).toBeNull();
});

it("never renders the single-rep view, coach, share or pro lookup for a sequence record", async () => {
  const loadPros = vi.fn();
  const id = await save(sequenceOk(), { video: true });
  render(<ResultsView id={id} storeP={storeP} loadPros={loadPros} />);
  await screen.findByRole("heading", { name: SUMMARY });
  expect(loadPros).not.toHaveBeenCalled();
  expect(screen.queryByRole("heading", { name: "Fix this first" })).toBeNull();
  expect(screen.queryByText(/level$/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Ask your coach" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^(Share|Preparing…)$/ })).toBeNull();
  expect(screen.queryByText(/Closest to/)).toBeNull();
});

it("deletes a sequence session after confirming and goes to Progress", async () => {
  push.mockClear();
  const id = await save(sequenceOk());
  render(<ResultsView id={id} storeP={storeP} />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete this session" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/progress"));
  expect(await store.analyses.get(id)).toBeUndefined();
});

it("shows the new-badge line on a sequence result", async () => {
  const id = await save(sequenceOk());
  render(<ResultsView id={id} storeP={storeP} badges="finisher" />);
  expect(await screen.findByText("New badge: Clinical finisher")).toBeInTheDocument();
});
