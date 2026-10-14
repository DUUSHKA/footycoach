import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { Mode } from "@/lib/store/types";
import { consistencyOk, consistencyRefilm, okOutcome, refilmOutcome } from "../results/fixtures";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let n = 0;
let store: Store;
let storeP: Promise<Store>;
const fetchMock = vi.fn();

beforeEach(async () => {
  store = createStore(await openDb(`results-coach-${n++}`));
  storeP = Promise.resolve(store);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:clip"), revokeObjectURL: vi.fn() });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TECH = "inside_foot_curl";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function save(result: unknown, mode: Mode = "single") {
  const rec = await store.analyses.put({ mode, techniqueId: TECH, level: "intermediate", result });
  return rec.id;
}

const open = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Ask your coach" }));
  return screen.getByRole("textbox", { name: "Your question" }) as HTMLTextAreaElement;
};

const send = () => fireEvent.click(screen.getByRole("button", { name: "Send" }));
const body = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body);

it("opens the chat from a button with the six chips, using the pro's short name", async () => {
  const id = await save(okOutcome({}, { matchedProId: "messi_curl" }));
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("button", { name: "Ask your coach" });
  expect(screen.queryByRole("textbox", { name: "Your question" })).toBeNull();
  await open();
  expect(screen.getAllByRole("button", { name: /^(What|How|Break|Give)/ })).toHaveLength(6);
  expect(screen.getByRole("button", { name: /^How does my technique compare to .+\?$/ })).not.toHaveTextContent("the pro");
  expect(screen.getByRole("button", { name: "What would make this a 90+?" })).toBeInTheDocument();
});

it("falls back to 'the pro' when there is no matched pro", async () => {
  const id = await save(okOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  await open();
  expect(screen.getByRole("button", { name: "How does my technique compare to the pro?" })).toBeInTheDocument();
});

it("a chip fills the input and does not send", async () => {
  const id = await save(okOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.click(screen.getByRole("button", { name: "Break down my ball contact" }));
  expect(input.value).toBe("Break down my ball contact");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("sends the stored outcome, mode, technique and profile and renders the reply", async () => {
  await store.profile.set({ name: "Sam", foot: "right", level: "intermediate", units: "metric", proGender: "all" });
  const outcome = okOutcome({}, { matchedProId: "messi_curl" });
  const id = await save(outcome);
  fetchMock.mockResolvedValue(json({ reply: "Plant closer to the ball." }));
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.change(input, { target: { value: "What now?" } });
  send();
  expect(await screen.findByText("Plant closer to the ball.")).toBeInTheDocument();
  expect(body(0)).toMatchObject({
    techniqueId: TECH,
    mode: "single",
    turns: [{ role: "user", text: "What now?" }],
    profile: { name: "Sam" },
  });
  expect(body(0).outcome).toEqual(JSON.parse(JSON.stringify(outcome)));
  expect(screen.getByText("You")).toBeInTheDocument();
  expect(screen.getByText("Coach")).toBeInTheDocument();
  expect(screen.getByRole("log")).toHaveAttribute("aria-live", "polite");
  expect(input.value).toBe("");
});

it("Enter sends and Shift+Enter does not", async () => {
  const id = await save(okOutcome());
  fetchMock.mockResolvedValue(json({ reply: "ok then" }));
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.change(input, { target: { value: "Hello" } });
  fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(await screen.findByText("ok then")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("disables the input and shows Thinking… while waiting", async () => {
  const id = await save(okOutcome());
  let resolve!: (r: Response) => void;
  fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.change(input, { target: { value: "Hi" } });
  send();
  await waitFor(() => expect(input).toBeDisabled());
  expect(screen.getByText("Thinking…")).toBeInTheDocument();
  resolve(json({ reply: "Done." }));
  expect(await screen.findByText("Done.")).toBeInTheDocument();
  expect(input).not.toBeDisabled();
  expect(screen.queryByText("Thinking…")).toBeNull();
});

it("shows the unavailable message as a coach bubble, logs it and drops the failed turn", async () => {
  const id = await save(okOutcome());
  const msg = "The coach isn't available right now. Try again later.";
  fetchMock.mockResolvedValueOnce(json({ message: msg }, 503)).mockResolvedValueOnce(json({ reply: "Back now." }));
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.change(input, { target: { value: "First" } });
  send();
  expect(await screen.findByText(msg)).toBeInTheDocument();
  await waitFor(async () => {
    const log = await store.crashLog.list();
    expect(log[0]).toMatchObject({ context: "coach-chat" });
    expect(log[0].message).toContain(msg);
    expect(log[0].message).toContain("503");
  });
  fireEvent.change(input, { target: { value: "Second" } });
  send();
  expect(await screen.findByText("Back now.")).toBeInTheDocument();
  expect(body(1).turns).toEqual([{ role: "user", text: "Second" }]);
});

it("shows the consistency chips and posts mode consistency", async () => {
  const id = await save(consistencyOk(), "consistency");
  fetchMock.mockResolvedValue(json({ reply: "Because of the plant." }));
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  expect(screen.getByRole("button", { name: "Why do my reps vary?" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Which rep should I copy?" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Give me a drill to make my reps more consistent" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Break down my ball contact" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Why do my reps vary?" }));
  send();
  await screen.findByText("Because of the plant.");
  expect(body(0).mode).toBe("consistency");
  expect(input.maxLength).toBe(1000);
});

it("is hidden on a refilm result until 'show anyway'", async () => {
  const id = await save(refilmOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByRole("button", { name: "Ask your coach" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /anyway/i }));
  expect(screen.getByRole("button", { name: "Ask your coach" })).toBeInTheDocument();
});

it("keeps Film again the only primary action on a shown-anyway refilm", async () => {
  const id = await save(refilmOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { level: 1 });
  fireEvent.click(screen.getByRole("button", { name: /anyway/i }));
  await open();
  expect(screen.getByRole("button", { name: "Send" }).className).toMatch(/secondary/);
  expect(screen.getByRole("link", { name: "Film again" }).className).toMatch(/primary/);
});

it("restores the draft after a failed send, ignores Enter while composing and disables chips while waiting", async () => {
  const id = await save(okOutcome());
  let resolve!: (r: Response) => void;
  fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.change(input, { target: { value: "My question" } });
  fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
  expect(fetchMock).not.toHaveBeenCalled();
  send();
  await waitFor(() => expect(input).toBeDisabled());
  expect(screen.getByRole("button", { name: "Break down my ball contact" })).toBeDisabled();
  resolve(json({ message: "Connection lost. Try again." }, 503));
  await screen.findByText("Connection lost. Try again.");
  expect(input.value).toBe("My question");
});

it("Enter inserts a newline on touch devices", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const id = await save(okOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  const input = await open();
  fireEvent.change(input, { target: { value: "Hi" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("is hidden on a consistency refilm until 'show anyway'", async () => {
  const id = await save(consistencyRefilm(), "consistency");
  render(<ResultsView id={id} storeP={storeP} />);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByRole("button", { name: "Ask your coach" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /anyway/i }));
  expect(screen.getByRole("button", { name: "Ask your coach" })).toBeInTheDocument();
});

it("is absent on legacy records", async () => {
  const rec = await store.analyses.put({
    mode: "single",
    techniqueId: TECH,
    level: "intermediate",
    result: { score: 70 },
    legacy: true,
  });
  render(<ResultsView id={rec.id} storeP={storeP} />);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByRole("button", { name: "Ask your coach" })).toBeNull();
});

it("demotes Send to secondary while the delete confirm is open", async () => {
  const id = await save(okOutcome());
  render(<ResultsView id={id} storeP={storeP} />);
  await open();
  expect(screen.getByRole("button", { name: "Send" }).className).toMatch(/primary/);
  fireEvent.click(screen.getByRole("button", { name: "Delete this session" }));
  expect(screen.getByRole("button", { name: "Send" }).className).toMatch(/secondary/);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Send" }).className).toMatch(/primary/);
});
