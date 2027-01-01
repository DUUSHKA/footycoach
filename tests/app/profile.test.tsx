import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ProfileForm } from "@/app/profile/ProfileForm";
import { ProfileScreen } from "@/app/profile/ProfileScreen";
import { StoragePanel } from "@/app/profile/StoragePanel";
import { exportAll } from "@/lib/store/backup";
import { createStore, openDb, type Store } from "@/lib/store/store";

let n = 0;
let store: Store;
let storeP: Promise<Store>;

beforeEach(async () => {
  store = createStore(await openDb(`profile-test-${n++}`));
  storeP = Promise.resolve(store);
  Object.defineProperty(navigator, "storage", { value: { persist: vi.fn().mockResolvedValue(true) }, configurable: true });
});

const base = { name: "Sam", foot: "right", level: "intermediate", units: "metric", proGender: "all" } as const;

it("pre-fills the form from a saved profile", async () => {
  await store.profile.set({ ...base, age: 30, heightCm: 180, weightKg: 75, position: "Winger" });
  render(<ProfileForm storeP={storeP} />);
  expect(await screen.findByLabelText("Name")).toHaveValue("Sam");
  expect(screen.getByLabelText("Age")).toHaveValue(30);
  expect(screen.getByLabelText("Height")).toHaveValue(180);
  expect(screen.getByLabelText("Weight")).toHaveValue(75);
  expect(screen.getByLabelText("Level")).toHaveValue("intermediate");
  expect(screen.getByLabelText("Position")).toHaveValue("Winger");
});

it("persists a changed level on save", async () => {
  await store.profile.set(base);
  render(<ProfileForm storeP={storeP} />);
  fireEvent.change(await screen.findByLabelText("Level"), { target: { value: "semi_pro" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Profile saved")).toBeInTheDocument();
  expect((await store.profile.get())?.level).toBe("semi_pro");
});

it("keeps the level history and dismissal time when the form saves", async () => {
  const levelHistory = [{ level: "intermediate" as const, at: "2026-10-01T00:00:00.000Z", note: "Moved from Beginner" }];
  await store.profile.set({ ...base, levelHistory, levelRecDismissedAt: "2026-10-02T00:00:00.000Z" });
  render(<ProfileForm storeP={storeP} />);
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Kon" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Profile saved");
  const saved = await store.profile.get();
  expect(saved?.name).toBe("Kon");
  expect(saved?.levelHistory).toEqual(levelHistory);
  expect(saved?.levelRecDismissedAt).toBe("2026-10-02T00:00:00.000Z");
});

it("stores an imperial height in centimetres", async () => {
  await store.profile.set(base);
  render(<ProfileForm storeP={storeP} />);
  fireEvent.change(await screen.findByLabelText("Units"), { target: { value: "imperial" } });
  fireEvent.change(screen.getByLabelText("Height (ft)"), { target: { value: "6" } });
  fireEvent.change(screen.getByLabelText("Height (in)"), { target: { value: "0" } });
  fireEvent.change(screen.getByLabelText("Weight (lbs)"), { target: { value: "180" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Profile saved");
  const saved = await store.profile.get();
  expect(saved?.units).toBe("imperial");
  expect(saved?.heightCm).toBe(182.9);
  expect(saved?.weightKg).toBe(81.6);
});

it("shows video usage in decimal megabytes", async () => {
  await store.videos.save(new Blob([new Uint8Array(10)]), { durationSec: 1 });
  vi.spyOn(store.videos, "usage").mockResolvedValue({ bytes: 250_000_000, count: 3 });
  render(<StoragePanel storeP={storeP} />);
  expect(await screen.findByText("250 MB of 1,000 MB used by videos")).toBeInTheDocument();
  expect(screen.getByText("Videos aren't included in backups.")).toBeInTheDocument();
  await waitFor(() => expect(navigator.storage.persist).toHaveBeenCalledTimes(1));
});

it("rejects an invalid import file", async () => {
  render(<StoragePanel storeP={storeP} />);
  const file = new File(["not json at all"], "bad.json", { type: "application/json" });
  fireEvent.change(await screen.findByLabelText("Import backup"), { target: { files: [file] } });
  expect(await screen.findByText("That file isn't a FootyCoach backup.")).toBeInTheDocument();
});

it("shows a message when storage cannot be opened", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(<ProfileForm storeP={Promise.reject(new Error("no idb"))} />);
  expect(await screen.findByText("Storage isn't available in this browser.")).toBeInTheDocument();
  spy.mockRestore();
});

it("shows a message when saving fails", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await store.profile.set(base);
  vi.spyOn(store.profile, "set").mockRejectedValue(new Error("disk full"));
  render(<ProfileForm storeP={storeP} />);
  await screen.findByLabelText("Name");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Couldn't save your profile.")).toBeInTheDocument();
  spy.mockRestore();
});

it("refreshes the form after an import adds a profile", async () => {
  const source = createStore(await openDb(`profile-test-src-${n++}`));
  await source.profile.set({ ...base, name: "Imported" });
  const backup = JSON.stringify(await exportAll(source));
  render(<ProfileScreen storeP={storeP} />);
  expect(await screen.findByLabelText("Name")).toHaveValue("");
  const file = new File([backup], "backup.json", { type: "application/json" });
  fireEvent.change(screen.getByLabelText("Import backup"), { target: { files: [file] } });
  await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("Imported"));
});

it("treats negative numbers as unset", async () => {
  await store.profile.set({ ...base, age: 30, heightCm: 180 });
  render(<ProfileForm storeP={storeP} />);
  fireEvent.change(await screen.findByLabelText("Age"), { target: { value: "-5" } });
  fireEvent.change(screen.getByLabelText("Height"), { target: { value: "-1" } });
  // min="0" blocks this in the browser; submit directly to check the guard behind it.
  fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form") as HTMLFormElement);
  await screen.findByText("Profile saved");
  const saved = await store.profile.get();
  expect(saved?.age).toBeUndefined();
  expect(saved?.heightCm).toBeUndefined();
});

it("shows position labels in sentence case and stores the old values", async () => {
  await store.profile.set(base);
  render(<ProfileForm storeP={storeP} />);
  const select = await screen.findByLabelText("Position");
  expect(screen.getByRole("option", { name: "Center back" })).toHaveValue("Center Back");
  expect(screen.getByRole("option", { name: "Defensive mid" })).toHaveValue("Defensive Mid");
  fireEvent.change(select, { target: { value: "Center Back" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Profile saved");
  expect((await store.profile.get())?.position).toBe("Center Back");
});

it("imports an old-app export", async () => {
  render(<StoragePanel storeP={storeP} />);
  const dump = { footycoach_gemini_v1: JSON.stringify({ power: [{ score: 70, date: "Mar 1" }] }) };
  const file = new File([JSON.stringify(dump)], "legacy.json", { type: "application/json" });
  fireEvent.change(await screen.findByLabelText("Import backup"), { target: { files: [file] } });
  expect(await screen.findByText("Imported 1 analysis, 0 drills, 0 badges.")).toBeInTheDocument();
});

it("keeps exact metric values through a metric, imperial, metric toggle", async () => {
  await store.profile.set({ ...base, heightCm: 180, weightKg: 75 });
  render(<ProfileForm storeP={storeP} />);
  const units = await screen.findByLabelText("Units");
  fireEvent.change(units, { target: { value: "imperial" } });
  fireEvent.change(screen.getByLabelText("Units"), { target: { value: "metric" } });
  expect(screen.getByLabelText("Height")).toHaveValue(180);
  expect(screen.getByLabelText("Weight")).toHaveValue(75);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Profile saved");
  const saved = await store.profile.get();
  expect(saved?.heightCm).toBe(180);
  expect(saved?.weightKg).toBe(75);
});

it("saves a profile left in imperial without drifting the stored metric values", async () => {
  await store.profile.set({ ...base, heightCm: 180, weightKg: 75 });
  render(<ProfileForm storeP={storeP} />);
  fireEvent.change(await screen.findByLabelText("Units"), { target: { value: "imperial" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Profile saved");
  const saved = await store.profile.get();
  expect(saved?.units).toBe("imperial");
  expect(saved?.heightCm).toBe(180);
  expect(saved?.weightKg).toBe(75);
});

it("groups the fields into About you and Coaching", async () => {
  render(<ProfileForm storeP={storeP} />);
  const about = within(await screen.findByRole("region", { name: "About you" }));
  for (const label of ["Name", "Age", "Units", "Height", "Weight"]) expect(about.getByLabelText(label)).toBeInTheDocument();
  const coaching = within(screen.getByRole("region", { name: "Coaching" }));
  for (const label of ["Preferred foot", "Level", "Position", "Pro references"])
    expect(coaching.getByLabelText(label)).toBeInTheDocument();
});
