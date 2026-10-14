import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AnalyzeFlow } from "@/app/analyze/AnalyzeFlow";
import AnalyzePage from "@/app/analyze/page";
import { techniqueIndex } from "@/content/client";
import type { ClientAnalysisDeps, ClientAnalysisResult, ShotRequest } from "@/lib/analyze/runClientAnalysis";
import { SHOT_ID } from "@/lib/shot/ids";
import { createStore, openDb, type Store } from "@/lib/store/store";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let n = 0;
let storeP: Promise<Store>;

beforeEach(async () => {
  push.mockReset();
  storeP = Promise.resolve(createStore(await openDb(`analyze-shot-${n++}`)));
});

type Run = (
  f: File,
  id: string,
  d: ClientAnalysisDeps,
  mode?: "single" | "consistency" | "sequence" | "shot",
  hints?: string[],
  shot?: ShotRequest,
) => Promise<ClientAnalysisResult>;

const clip = () => new File([new Uint8Array(10)], "clip.mp4", { type: "video/mp4" });
const okRun = () => vi.fn<Run>(async () => ({ ok: true, analysisId: "x1", newBadges: [] }));

async function choose() {
  fireEvent.change(await screen.findByLabelText("Choose from library"), { target: { files: [clip()] } });
}

async function analyse(run: ReturnType<typeof okRun>) {
  fireEvent.click(screen.getByRole("button", { name: "Analyse" }));
  await waitFor(() => expect(run).toHaveBeenCalled());
  await waitFor(() => expect(push).toHaveBeenCalled());
  return run.mock.calls[0];
}

const chip = (name: string) => screen.getByRole("button", { name });
const shotType = (label: string) => within(screen.getByRole("group", { name: "Shot type" })).getByLabelText(label);

it("shot mode shows shot types, distance chips and filming tips, and needs a file only", async () => {
  render(<AnalyzeFlow deps={{ storeP }} />);
  fireEvent.click(await screen.findByLabelText("Shot"));
  expect(screen.queryByLabelText("Technique")).not.toBeInTheDocument();
  expect(shotType("Open play")).toBeChecked();
  expect(shotType("Penalty")).not.toBeChecked();
  expect(shotType("Free kick")).not.toBeChecked();
  expect(screen.getByText("A shot from open play: first-time, volley, or after a dribble.")).toBeInTheDocument();
  const labels = ["6 yd · 5 m", "12 yd · 11 m", "18 yd · 16 m", "25 yd · 23 m", "30 yd · 27 m", "Other"];
  for (const l of labels) expect(chip(l)).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByText("Film from behind the shooter, slightly to one side, with the whole goal in frame.")).toBeInTheDocument();
  expect(screen.getByText("Make sure the ball can be seen from the kick until it reaches the goal.")).toBeInTheDocument();
  expect(screen.queryByText("Include the wall if you use one.")).not.toBeInTheDocument();
  fireEvent.click(shotType("Free kick"));
  expect(screen.getByText("A dead-ball shot, with or without a wall.")).toBeInTheDocument();
  expect(screen.getByText("Include the wall if you use one.")).toBeInTheDocument();
  const button = screen.getByRole("button", { name: "Analyse" });
  expect(button).toBeDisabled();
  await choose();
  expect(button).toBeEnabled();
});

it("sends the sentinel id, the shot mode and the distance in metres", async () => {
  const run = okRun();
  render(<AnalyzeFlow initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(shotType("Free kick"));
  fireEvent.click(chip("18 yd · 16 m"));
  expect(chip("18 yd · 16 m")).toHaveAttribute("aria-pressed", "true");
  const [, id, , mode, hints, shot] = await analyse(run);
  expect(id).toBe(SHOT_ID);
  expect(mode).toBe("shot");
  expect(hints).toBeUndefined();
  expect(shot).toEqual({ mode: "freekick", distanceM: 16.5 });
});

it("sends no distance when none is picked, and a pressed chip toggles off", async () => {
  const run = okRun();
  render(<AnalyzeFlow initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(chip("25 yd · 23 m"));
  fireEvent.click(chip("25 yd · 23 m"));
  expect(chip("25 yd · 23 m")).toHaveAttribute("aria-pressed", "false");
  const [, , , , , shot] = await analyse(run);
  expect(shot).toEqual({ mode: "openplay", distanceM: null });
});

it("Other accepts 3 to 50 yards and rejects 2 or 60", async () => {
  const run = okRun();
  render(<AnalyzeFlow initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(chip("Other"));
  expect(chip("Other")).toHaveAttribute("aria-pressed", "true");
  const input = screen.getByLabelText("Distance in yards");
  const button = screen.getByRole("button", { name: "Analyse" });
  const message = "Enter a distance from 3 to 50 yards.";
  for (const bad of ["2", "60"]) {
    fireEvent.change(input, { target: { value: bad } });
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(button).toBeDisabled();
  }
  fireEvent.change(input, { target: { value: "3" } });
  expect(screen.queryByText(message)).not.toBeInTheDocument();
  expect(button).toBeEnabled();
  fireEvent.change(input, { target: { value: "50" } });
  expect(screen.queryByText(message)).not.toBeInTheDocument();
  const [, , , , , shot] = await analyse(run);
  expect(shot).toEqual({ mode: "openplay", distanceM: 45.7 });
});

it("penalty preselects 12 yd when no distance was picked", async () => {
  const run = okRun();
  render(<AnalyzeFlow initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(shotType("Penalty"));
  expect(screen.getByText("From the spot, 12 yards.")).toBeInTheDocument();
  expect(screen.getByText("Stand 2–3 m behind the penalty spot, slightly to one side.")).toBeInTheDocument();
  expect(chip("12 yd · 11 m")).toHaveAttribute("aria-pressed", "true");
  const [, , , , , shot] = await analyse(run);
  expect(shot).toEqual({ mode: "penalty", distanceM: 11 });
});

it("penalty keeps a distance the player picked, including no distance", async () => {
  const run = okRun();
  render(<AnalyzeFlow initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(chip("6 yd · 5 m"));
  fireEvent.click(shotType("Penalty"));
  expect(chip("6 yd · 5 m")).toHaveAttribute("aria-pressed", "true");
  expect(chip("12 yd · 11 m")).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(chip("6 yd · 5 m"));
  expect(screen.queryAllByRole("button", { pressed: true })).toHaveLength(0);
  const [, , , , , shot] = await analyse(run);
  expect(shot).toEqual({ mode: "penalty", distanceM: null });
});

it("keeps the shot choices across mode switches and sends what is on screen", async () => {
  const run = okRun();
  const shooting = techniqueIndex.find((t) => t.category === "shooting")!;
  render(<AnalyzeFlow initialTechnique={shooting.id} initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(shotType("Free kick"));
  fireEvent.click(chip("30 yd · 27 m"));
  fireEvent.click(screen.getByLabelText("One rep"));
  fireEvent.click(screen.getByLabelText("Shot"));
  expect(shotType("Free kick")).toBeChecked();
  expect(chip("30 yd · 27 m")).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(shotType("Open play"));
  expect(chip("30 yd · 27 m")).toHaveAttribute("aria-pressed", "true");
  const [, id, , mode, , shot] = await analyse(run);
  expect(id).toBe(SHOT_ID);
  expect(mode).toBe("shot");
  expect(shot).toEqual({ mode: "openplay", distanceM: 27.4 });
});

it("sends no shot options outside shot mode", async () => {
  const run = okRun();
  const shooting = techniqueIndex.find((t) => t.category === "shooting")!;
  render(<AnalyzeFlow initialTechnique={shooting.id} initialMode="shot" deps={{ storeP, run }} />);
  await choose();
  fireEvent.click(chip("18 yd · 16 m"));
  fireEvent.click(screen.getByLabelText("One rep"));
  const [, id, , mode, , shot] = await analyse(run);
  expect(id).toBe(shooting.id);
  expect(mode).toBe("single");
  expect(shot).toBeUndefined();
});

it("preselects Shot from ?mode=shot", async () => {
  render(await AnalyzePage({ searchParams: Promise.resolve({ mode: "shot" }) }));
  expect(await screen.findByLabelText("Shot")).toBeChecked();
});
