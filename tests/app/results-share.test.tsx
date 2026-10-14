import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ResultsView } from "@/app/results/[id]/ResultsView";
import { createStore, openDb, type Store } from "@/lib/store/store";
import type { Mode } from "@/lib/store/types";
import { consistencyOk, okOutcome, refilmOutcome } from "../results/fixtures";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let n = 0;
let store: Store;
let storeP: Promise<Store>;

beforeEach(async () => {
  store = createStore(await openDb(`results-share-${n++}`));
  storeP = Promise.resolve(store);
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
  // jsdom has no canvas.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(new Blob(["x"], { type: "image/png" })));
});

afterEach(() => vi.restoreAllMocks());

async function save(result: unknown, mode: Mode = "single", legacy?: true) {
  const rec = await store.analyses.put({
    mode,
    techniqueId: "inside_foot_curl",
    level: "intermediate",
    result,
    ...(legacy ? { legacy } : {}),
  });
  return rec.id;
}

const shareBtn = () => screen.findByRole("button", { name: "Share" }, { timeout: 5000 });

it("offers Share on ok single and consistency results", async () => {
  const { unmount } = render(<ResultsView id={await save(okOutcome())} storeP={storeP} />);
  await shareBtn();
  unmount();
  render(<ResultsView id={await save(consistencyOk(), "consistency")} storeP={storeP} />);
  await shareBtn();
});

it("hides Share on refilm and legacy results", async () => {
  const { unmount } = render(<ResultsView id={await save(refilmOutcome())} storeP={storeP} />);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
  unmount();
  render(<ResultsView id={await save({ score: 70 }, "single", true)} storeP={storeP} />);
  await screen.findByRole("heading", { level: 1 });
  expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
});

it("saves the card and says where, using the profile name", async () => {
  const toBlob = vi.fn((cb: BlobCallback) => cb(new Blob(["x"], { type: "image/png" })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(toBlob);
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<ResultsView id={await save(okOutcome())} storeP={storeP} />);
  fireEvent.click(await shareBtn());
  expect(await screen.findByText(/^Saved footycoach-inside_foot_curl-\d{4}-\d{2}-\d{2}\.png$/)).toBeInTheDocument();
  expect(click).toHaveBeenCalledOnce();
});

it("calls navigator.share synchronously inside the click", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(new Blob(["x"], { type: "image/png" })));
  const share = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { canShare: () => true, share });
  try {
    render(<ResultsView id={await save(okOutcome())} storeP={storeP} />);
    fireEvent.click(await shareBtn());
    expect(share).toHaveBeenCalledOnce();
    expect(share.mock.calls[0][0].files[0].name).toMatch(/^footycoach-/);
  } finally {
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "share");
  }
});

it("shows an error and logs a crash when the image can't be made", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  render(<ResultsView id={await save(okOutcome())} storeP={storeP} />);
  fireEvent.click(await shareBtn());
  expect(await screen.findByText("Couldn't create the image.")).toBeInTheDocument();
  await waitFor(async () => expect((await store.crashLog.list()).some((c) => c.context === "share")).toBe(true));
});

it("shows an error and logs a share crash when saving the card throws", async () => {
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
    throw new Error("disk full");
  });
  render(<ResultsView id={await save(okOutcome())} storeP={storeP} />);
  fireEvent.click(await shareBtn());
  expect(await screen.findByText("Couldn't create the image.")).toBeInTheDocument();
  await waitFor(async () => expect((await store.crashLog.list()).some((c) => c.context === "share" && c.message === "disk full")).toBe(true));
});
