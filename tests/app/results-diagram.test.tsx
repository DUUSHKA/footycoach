import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { okOutcome } from "../results/fixtures";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const capture = vi.fn();
vi.mock("@/lib/video/captureFrame", () => ({ captureFrame: (...a: unknown[]) => capture(...a) }));

let n = 0;
let store: Store;
const fetchMock = vi.fn();
const labels = ["Plant foot", "Hip position", "Contact point", "Follow-through", "Body shape", "Head position"];
const card = {
  title: "Curl comparison",
  checkpoints: labels.map((label) => ({ label, proTechnique: `pro ${label}`, playerFocus: `focus ${label}`, phase: "Contact", score: 55 })),
  keyDifference: "You open the hip late.",
  visualCue: "Wrap the foot around the ball",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const loadPros = async () =>
  ({
    pros: [{ id: "messi_curl", playerId: "messi", style: "Curl" }],
    players: [{ id: "messi", name: "Lionel Messi", short: "Messi" }],
  }) as never;

beforeEach(async () => {
  store = createStore(await openDb(`results-diagram-${n++}`));
  fetchMock.mockReset();
  capture.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:clip"), revokeObjectURL: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function show(withClip = true) {
  let videoId: string | undefined;
  if (withClip) {
    const v = await store.videos.save(new Blob([new Uint8Array(4)], { type: "video/mp4" }), { durationSec: 9 });
    if (v.ok) videoId = v.id;
  }
  const rec = await store.analyses.put({
    mode: "single",
    techniqueId: "inside_foot_curl",
    level: "intermediate",
    result: okOutcome({}, { matchedProId: "messi_curl" }),
    ...(videoId ? { videoId } : {}),
  });
  render(<ResultsView id={rec.id} storeP={Promise.resolve(store)} loadPros={loadPros} />);
}

async function openSection() {
  fireEvent.click(await screen.findByRole("button", { name: /Compare with Messi/ }));
  return screen.getByRole("region", { name: /Compare with Messi/ });
}

it("hides the section without a stored clip", async () => {
  await show(false);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByRole("button", { name: /Compare with/ })).toBeNull();
});

it("captures, compares and renders six checkpoints with player focus", async () => {
  capture.mockResolvedValue({ base64: "QUJD", dataUrl: "data:image/jpeg;base64,QUJD" });
  fetchMock.mockResolvedValue(json({ diagram: card }));
  await show();
  const region = await openSection();
  expect(within(region).getByRole("button", { name: "Compare with Messi" })).toBeDisabled();
  fireEvent.click(within(region).getByRole("button", { name: "Capture this frame" }));
  expect(await within(region).findByRole("img", { name: "Captured frame" })).toBeInTheDocument();
  const compare = within(region).getByRole("button", { name: "Compare with Messi" });
  await waitFor(() => expect(compare).toBeEnabled());
  fireEvent.click(compare);
  expect(await within(region).findByText("Focus: focus Plant foot")).toBeInTheDocument();
  for (const l of labels) expect(within(region).getByText(l)).toBeInTheDocument();
  expect(within(region).getByText("Pro: pro Head position")).toBeInTheDocument();
  expect(within(region).getByText("Feel: Wrap the foot around the ball")).toBeInTheDocument();
  expect(within(region).getByText("You open the hip late.")).toBeInTheDocument();
  const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(sent).toMatchObject({ techniqueId: "inside_foot_curl", proId: "messi_curl", image: { mediaType: "image/jpeg", base64: "QUJD" } });
  expect(sent.phaseScores).toBeTypeOf("object");
});

it("shows a message when the capture fails and keeps the button usable", async () => {
  capture.mockResolvedValue(null);
  await show();
  const region = await openSection();
  fireEvent.click(within(region).getByRole("button", { name: "Capture this frame" }));
  expect(await within(region).findByText("Couldn't capture this frame.")).toBeInTheDocument();
  expect(within(region).getByRole("button", { name: "Capture this frame" })).toBeEnabled();
});

it("shows the server message when the comparison fails and keeps the button usable", async () => {
  capture.mockResolvedValue({ base64: "QUJD", dataUrl: "data:image/jpeg;base64,QUJD" });
  fetchMock.mockResolvedValue(json({ message: "Couldn't build the comparison. Try another frame." }, 502));
  await show();
  const region = await openSection();
  fireEvent.click(within(region).getByRole("button", { name: "Capture this frame" }));
  await within(region).findByRole("img", { name: "Captured frame" });
  const compare = within(region).getByRole("button", { name: "Compare with Messi" });
  await waitFor(() => expect(compare).toBeEnabled());
  fireEvent.click(compare);
  expect(await within(region).findByText("Couldn't build the comparison. Try another frame.")).toBeInTheDocument();
  expect(compare).toBeEnabled();
});

const crashes = async () => (await store.crashLog.list()).filter((c) => c.context === "diagram");

it("logs a diagram crash when the capture fails", async () => {
  capture.mockResolvedValue(null);
  await show();
  const region = await openSection();
  fireEvent.click(within(region).getByRole("button", { name: "Capture this frame" }));
  await within(region).findByText("Couldn't capture this frame.");
  await waitFor(async () => expect(await crashes()).toHaveLength(1));
});

it("logs a diagram crash with the message and status when the comparison fails", async () => {
  capture.mockResolvedValue({ base64: "QUJD", dataUrl: "data:image/jpeg;base64,QUJD" });
  fetchMock.mockResolvedValue(json({ message: "Couldn't build the comparison. Try another frame." }, 502));
  await show();
  const region = await openSection();
  fireEvent.click(within(region).getByRole("button", { name: "Capture this frame" }));
  await within(region).findByRole("img", { name: "Captured frame" });
  const compare = within(region).getByRole("button", { name: "Compare with Messi" });
  await waitFor(() => expect(compare).toBeEnabled());
  fireEvent.click(compare);
  await within(region).findByText("Couldn't build the comparison. Try another frame.");
  await waitFor(async () => expect(await crashes()).toHaveLength(1));
  expect((await crashes())[0].message).toBe("Couldn't build the comparison. Try another frame. (status 502)");
});
