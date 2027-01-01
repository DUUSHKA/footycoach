import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ProgressView } from "@/app/progress/ProgressView";
import { TrainHub } from "@/app/_train/TrainHub";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { shotOk } from "../results/fixtures";

let n = 0;
let store: Store;
let storeP: Promise<Store>;
const now = new Date("2026-12-31T12:00:00.000Z");
const button = { name: "Load sample data" };

beforeEach(async () => {
  store = createStore(await openDb(`sample-test-${n++}`));
  storeP = Promise.resolve(store);
});

const putShot = () =>
  store.analyses.put({ mode: "shot", techniqueId: "shot", level: "intermediate", result: shotOk() });

it("Home fills in after loading the sample data, without a reload", async () => {
  render(<TrainHub storeP={storeP} now={now} />);
  expect(await screen.findByRole("heading", { name: "No sessions yet" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", button));
  expect(await screen.findByText(/^Sample player · Intermediate/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Latest result/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", button)).not.toBeInTheDocument();
});

it("says the sample data is made up before it is loaded", async () => {
  render(<TrainHub storeP={storeP} now={now} />);
  expect(await screen.findByText(/made-up results/)).toBeInTheDocument();
});

it("Home doesn't offer sample data once there is a real session", async () => {
  await putShot();
  render(<TrainHub storeP={storeP} now={now} />);
  await screen.findByText(/^Player · Intermediate/);
  expect(screen.queryByRole("button", button)).not.toBeInTheDocument();
});

it("keeps an existing profile when the sample data loads", async () => {
  await store.profile.set({ name: "Alex", foot: "left", level: "advanced", units: "metric", proGender: "all" });
  render(<TrainHub storeP={storeP} now={now} />);
  fireEvent.click(await screen.findByRole("button", button));
  await screen.findByRole("link", { name: /Latest result/ });
  expect(screen.getByText(/^Alex · Advanced/)).toBeInTheDocument();
  expect((await store.profile.get())?.name).toBe("Alex");
});

it("Progress shows its tabs after loading the sample data", async () => {
  render(<ProgressView storeP={storeP} now={now} />);
  fireEvent.click(await screen.findByRole("button", button));
  expect(await screen.findByRole("tablist")).toBeInTheDocument();
});

it("Progress doesn't offer sample data when a shot is stored", async () => {
  await putShot();
  render(<ProgressView storeP={storeP} now={now} />);
  await screen.findByText(/^No scored sessions yet/);
  expect(screen.queryByRole("button", button)).not.toBeInTheDocument();
});

it("says so when the sample data can't be stored, and lets you try again", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(<TrainHub storeP={storeP} now={now} />);
  const load = await screen.findByRole("button", button);
  store.db.close();
  fireEvent.click(load);
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the sample data. Try again.");
  await waitFor(() => expect(screen.getByRole("button", button)).toBeEnabled());
  spy.mockRestore();
});
