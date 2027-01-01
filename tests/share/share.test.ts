import { afterEach, expect, it, vi } from "vitest";
import { cardFilename, cardModel } from "@/lib/share/cardModel";
import { drawCard, readPalette, type Palette } from "@/lib/share/drawCard";
import { renderCardBlob, shareOrSave } from "@/lib/share/shareImage";
import type { AnalysisRecord } from "@/lib/store/types";
import { consistencyOk, consistencyRefilm, okOutcome, refilmOutcome } from "../results/fixtures";

const rec = (result: unknown, mode: AnalysisRecord["mode"] = "single", legacy?: true): AnalysisRecord => ({
  id: "a1",
  userId: "local",
  schemaVersion: 1,
  mode,
  techniqueId: "inside_foot_curl",
  level: "beginner",
  result,
  createdAt: "2026-10-14T12:00:00.000Z",
  ...(legacy ? { legacy } : {}),
});

afterEach(() => vi.restoreAllMocks());

it("builds a single card with the real profile name and level, tier and pro", () => {
  const m = cardModel(rec(okOutcome({ overallScore: 78 })), { name: "Sam", level: "advanced" }, "Messi")!;
  expect(m.scoreText).toBe("78");
  expect(m.tierLabel).toBe("Gold");
  expect(m.subtitle).toBe("Closest to Messi");
  expect(m.nameLine).toBe("Sam · Advanced");
  expect(m.dateLine).toBe("14 Oct 2026");
  expect(m.technique).not.toBe("");
});

it("falls back to Player and the record level without a profile", () => {
  expect(cardModel(rec(okOutcome()))!.nameLine).toBe("Player · Beginner");
});

it("builds a consistency card from the session score, its tier and the rating", () => {
  const m = cardModel(rec(consistencyOk(), "consistency"))!;
  expect(m.scoreText).toBe("69");
  expect(m.tierLabel).toBe("Silver");
  expect(m.subtitle).toBe("3 reps · Fairly consistent");
});

it("returns nothing for refilm, legacy or unreadable results", () => {
  expect(cardModel(rec(refilmOutcome()))).toBeNull();
  expect(cardModel(rec(consistencyRefilm(), "consistency"))).toBeNull();
  expect(cardModel(rec({ score: 70 }, "single", true))).toBeNull();
  expect(cardModel(rec(null))).toBeNull();
});

it("names the file after the technique and day", () => {
  expect(cardFilename(rec(okOutcome()))).toMatch(/^footycoach-inside_foot_curl-\d{4}-\d{2}-\d{2}\.png$/);
});

it("reads the palette from the colour tokens", () => {
  const el = document.createElement("div");
  el.style.setProperty("--color-accent", " #123456 ");
  document.body.append(el);
  expect(readPalette(el).accent).toBe("#123456");
  el.remove();
});

it("falls back to default colours when a token is empty", () => {
  const el = document.createElement("div");
  document.body.append(el);
  expect(readPalette(el).accent).toMatch(/^#/);
  el.remove();
});

it("draws the technique, score and wordmark", () => {
  const texts: string[] = [];
  const widths: Record<string, number | undefined> = {};
  const arcs: number[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop) =>
        prop === "fillText" ? (s: string, _x: number, _y: number, w?: number) => (texts.push(s), (widths[s] = w)) : prop === "arc" ? (...a: number[]) => arcs.push(a[4]) : () => {},
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  const palette: Palette = { bg: "a", surface: "b", text: "c", muted: "d", accent: "e", border: "f" };
  const model = cardModel(rec(okOutcome({ overallScore: 50 })), { name: "K", level: "elite" }, "Messi")!;
  drawCard(ctx, model, palette);
  expect(texts).toContain(model.technique);
  expect(texts).toContain("50");
  expect(texts).toContain("FootyCoach");
  expect(texts).toContain("Closest to Messi");
  expect(texts).toContain("K · Elite");
  expect(widths[model.technique]).toBeGreaterThan(0);
  expect(widths["K · Elite"]).toBeGreaterThan(0);
  expect(arcs[1]).toBeCloseTo(-Math.PI / 2 + Math.PI);
});

const blob = new Blob(["x"], { type: "image/png" });

function fakeDoc() {
  const click = vi.fn();
  const doc = {
    createElement: vi.fn(() => ({ click, remove: vi.fn() })),
    body: { appendChild: vi.fn() },
  } as unknown as Document;
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
  return { doc, click };
}

it("saves through an anchor when sharing files is unsupported", async () => {
  const { doc, click } = fakeDoc();
  expect(await shareOrSave(blob, "a.png", "t", {} as Navigator, doc)).toBe("saved");
  expect(click).toHaveBeenCalledOnce();
});

it("shares when the browser can share files", async () => {
  const { doc, click } = fakeDoc();
  const nav = { canShare: () => true, share: vi.fn().mockResolvedValue(undefined) } as unknown as Navigator;
  expect(await shareOrSave(blob, "a.png", "t", nav, doc)).toBe("shared");
  expect(click).not.toHaveBeenCalled();
});

it("reports cancelled on AbortError without downloading", async () => {
  const { doc, click } = fakeDoc();
  const nav = { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException("no", "AbortError")) } as unknown as Navigator;
  expect(await shareOrSave(blob, "a.png", "t", nav, doc)).toBe("cancelled");
  expect(click).not.toHaveBeenCalled();
});

it("falls back to saving when sharing fails otherwise", async () => {
  const { doc, click } = fakeDoc();
  const nav = { canShare: () => true, share: vi.fn().mockRejectedValue(new Error("boom")) } as unknown as Navigator;
  expect(await shareOrSave(blob, "a.png", "t", nav, doc)).toBe("saved");
  expect(click).toHaveBeenCalledOnce();
});

it("renderCardBlob rejects when the canvas has no 2D context", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const model = cardModel(rec(okOutcome()));
  await expect(renderCardBlob(model!)).rejects.toThrow("Canvas is not available");
});
