import "fake-indexeddb/auto";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AnalyzeFlow } from "@/app/analyze/AnalyzeFlow";
import AnalyzePage from "@/app/analyze/page";
import { techniqueIndex } from "@/content/client";
import type { ClientAnalysisDeps, ClientAnalysisResult, Stage } from "@/lib/analyze/runClientAnalysis";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE } from "@/lib/store/useStoreP";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let n = 0;
let storeP: Promise<Store>;

beforeEach(async () => {
  push.mockReset();
  storeP = Promise.resolve(createStore(await openDb(`analyze-screen-${n++}`)));
});

const shot = techniqueIndex.find((t) => t.category === "shooting")!;
const touch = techniqueIndex.find((t) => t.category === "first_touch")!;
const clip = () => new File([new Uint8Array(10)], "clip.mp4", { type: "video/mp4" });

type Run = (
  f: File,
  id: string,
  d: ClientAnalysisDeps,
  mode?: "single" | "consistency" | "sequence",
  hints?: string[],
) => Promise<ClientAnalysisResult>;

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function beforeUnloadPrevented() {
  const ev = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(ev);
  return ev.defaultPrevented;
}

async function choose(file = clip()) {
  fireEvent.change(await screen.findByLabelText("Choose from library"), {
    target: { files: [file] },
  });
}

it("groups techniques by category and preselects the query technique", async () => {
  render(<AnalyzeFlow initialTechnique={touch.id} deps={{ storeP }} />);
  const select = await screen.findByLabelText("Technique");
  expect(select).toHaveValue(touch.id);
  expect(within(select).getByRole("group", { name: "Shooting" })).toBeInTheDocument();
  expect(within(select).getByRole("group", { name: "First touch" })).toBeInTheDocument();
  expect(within(select).getByRole("group", { name: "Set pieces" })).toBeInTheDocument();
  expect(screen.getByLabelText("Film a clip")).toHaveAttribute("capture", "environment");
  expect(screen.getByLabelText("Film a clip")).toHaveAttribute("accept", "video/*");
  expect(screen.getByLabelText("Choose from library")).not.toHaveAttribute("capture");
});

it("keeps Analyse disabled until a technique and a file are chosen", async () => {
  render(<AnalyzeFlow deps={{ storeP }} />);
  const button = await screen.findByRole("button", { name: "Analyse" });
  expect(button).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Technique"), {
    target: { value: shot.id },
  });
  expect(button).toBeDisabled();
  await choose();
  expect(button).toBeEnabled();
  expect(screen.getByText("clip.mp4")).toBeInTheDocument();
});

it("shows stages, warns before leaving while busy, and opens the result", async () => {
  const gate = deferred<ClientAnalysisResult>();
  const run = vi.fn<Run>(async (_f, _id, d) => {
    d.onStage("measuring");
    d.onStage("uploading");
    return gate.promise;
  });
  render(<AnalyzeFlow initialTechnique={shot.id} deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  expect(await screen.findByText("Uploading the clip…")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Analyse" })).toBeDisabled();
  expect(run.mock.calls[0][1]).toBe(shot.id);

  // The listener is attached in a passive effect, which can flush after the DOM update findBy* waits on.
  await waitFor(() => expect(beforeUnloadPrevented()).toBe(true));

  await act(async () => gate.resolve({ ok: true, analysisId: "a1", newBadges: [] }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/results/a1"));
});

it("shows the error and keeps the selection so Analyse retries", async () => {
  const run = vi
    .fn<Run>()
    .mockResolvedValueOnce({
      ok: false,
      message: "Connection lost. Try again.",
    })
    .mockResolvedValueOnce({ ok: true, analysisId: "a2", newBadges: [] });
  render(<AnalyzeFlow initialTechnique={shot.id} deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Connection lost. Try again.");
  expect(screen.getByLabelText("Technique")).toHaveValue(shot.id);

  // Cleanup of the listener is also a passive effect; wait for it rather than assuming it ran.
  await waitFor(() => expect(beforeUnloadPrevented()).toBe(false));

  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/results/a2"));
  expect(run).toHaveBeenCalledTimes(2);
});

it("shows the storage message when the store cannot open", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(<AnalyzeFlow deps={{ storeP: Promise.reject(new Error("no idb")) }} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(STORAGE_UNAVAILABLE);
  spy.mockRestore();
});

it("labels every stage", async () => {
  const stages: Stage[] = ["checking", "measuring", "uploading", "analysing", "saving"];
  const texts = ["Checking the clip…", "Measuring your movement…", "Uploading the clip…", "Analysing…", "Saving…"];
  for (const [i, stage] of stages.entries()) {
    const gate = deferred<ClientAnalysisResult>();
    const run = vi.fn<Run>(async (_f, _id, d) => {
      d.onStage(stage);
      return gate.promise;
    });
    const { unmount } = render(<AnalyzeFlow initialTechnique={shot.id} deps={{ storeP, run }} />);
    await choose();
    fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
    expect(await screen.findByText(texts[i])).toBeInTheDocument();
    await act(async () => gate.resolve({ ok: false, message: "x" }));
    unmount();
  }
});

it("defaults to one rep and shows helper text only for several reps", async () => {
  render(<AnalyzeFlow initialTechnique={shot.id} deps={{ storeP }} />);
  const group = await screen.findByRole("group", { name: "Analysis type" });
  expect(within(group).getByLabelText("One rep")).toBeChecked();
  expect(screen.queryByText("Film 3–6 reps of the same technique in one clip.")).not.toBeInTheDocument();
  fireEvent.click(within(group).getByLabelText("Several reps"));
  expect(screen.getByText("Film 3–6 reps of the same technique in one clip.")).toBeInTheDocument();
});

it("preselects several reps from the initial mode", async () => {
  render(<AnalyzeFlow initialTechnique={shot.id} initialMode="consistency" deps={{ storeP }} />);
  expect(await screen.findByLabelText("Several reps")).toBeChecked();
});

it("sends the visible mode even when switched after picking a file", async () => {
  const run = vi.fn<Run>(async () => ({ ok: true, analysisId: "a1", newBadges: [] }));
  render(<AnalyzeFlow initialTechnique={shot.id} deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(screen.getByLabelText("Several reps"));
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  await waitFor(() => expect(run).toHaveBeenCalled());
  expect(run.mock.calls[0][3]).toBe("consistency");
});

it("appends the earned badge ids to the results url", async () => {
  const run = vi.fn<Run>(async () => ({ ok: true, analysisId: "a9", newBadges: ["finisher", "sniper"] }));
  render(<AnalyzeFlow initialTechnique={shot.id} deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/results/a9?badges=finisher,sniper"));
});

async function addHint(name: string) {
  const select = screen.getByLabelText("Technique to add");
  const id = techniqueIndex.find((t) => t.name === name)!.id;
  fireEvent.change(select, { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
}

it("sequence mode replaces the technique picker with an optional ordered hint list", async () => {
  render(<AnalyzeFlow deps={{ storeP }} />);
  fireEvent.click(await screen.findByLabelText("Sequence"));
  expect(screen.getByText("Do 2–6 different techniques back to back in one clip.")).toBeInTheDocument();
  expect(screen.queryByLabelText("Technique")).not.toBeInTheDocument();
  expect(screen.getByRole("group", { name: "Techniques you did (optional)" })).toBeInTheDocument();
  expect(within(screen.getByLabelText("Technique to add")).getByRole("group", { name: "Dribbling" })).toBeInTheDocument();
  const analyse = screen.getByRole("button", { name: "Analyse" });
  expect(analyse).toBeDisabled();
  await choose();
  expect(analyse).toBeEnabled();
});

it("adds numbered hints in order, removes one, and sends them with the sentinel id", async () => {
  const run = vi.fn<Run>(async () => ({ ok: true, analysisId: "s1", newBadges: [] }));
  render(<AnalyzeFlow initialMode="sequence" deps={{ storeP, run }} />);
  await screen.findByLabelText("Technique to add");
  await addHint(shot.name);
  await addHint(touch.name);
  await addHint(shot.name);
  const list = screen.getByRole("list");
  expect(list.tagName).toBe("OL");
  expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
    expect.stringContaining(shot.name),
    expect.stringContaining(touch.name),
    expect.stringContaining(shot.name),
  ]);
  fireEvent.click(within(list).getAllByRole("button", { name: `Remove ${shot.name}` })[0]);
  expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  await choose();
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  await waitFor(() => expect(run).toHaveBeenCalled());
  const [, id, , mode, hints] = run.mock.calls[0];
  expect(id).toBe(SEQUENCE_ID);
  expect(mode).toBe("sequence");
  expect(hints).toEqual([touch.id, shot.id]);
  await waitFor(() => expect(push).toHaveBeenCalledWith("/results/s1"));
});

it("disables Add at eight hints", async () => {
  render(<AnalyzeFlow initialMode="sequence" deps={{ storeP }} />);
  await screen.findByLabelText("Technique to add");
  for (let i = 0; i < 8; i++) await addHint(shot.name);
  expect(screen.getAllByRole("listitem")).toHaveLength(8);
  expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
});

it("keeps hints across a mode switch and sends none in single mode", async () => {
  const run = vi.fn<Run>(async () => ({ ok: true, analysisId: "a1", newBadges: [] }));
  render(<AnalyzeFlow initialTechnique={shot.id} initialMode="sequence" deps={{ storeP, run }} />);
  await screen.findByLabelText("Technique to add");
  await addHint(touch.name);
  fireEvent.click(screen.getByLabelText("One rep"));
  expect(screen.getByLabelText("Technique")).toHaveValue(shot.id);
  fireEvent.click(screen.getByLabelText("Sequence"));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(screen.getByLabelText("One rep"));
  await choose();
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  await waitFor(() => expect(run).toHaveBeenCalled());
  expect(run.mock.calls[0][1]).toBe(shot.id);
  expect(run.mock.calls[0][3]).toBe("single");
  expect(run.mock.calls[0][4]).toBeUndefined();
});

it("preselects Sequence from ?mode=sequence", async () => {
  render(await AnalyzePage({ searchParams: Promise.resolve({ mode: "sequence" }) }));
  expect(await screen.findByLabelText("Sequence")).toBeChecked();
});
