// Turns a card model into a PNG and hands it to the system share sheet, or saves it.
import type { CardModel } from "./cardModel";
import { drawCard, readFont, readPalette } from "./drawCard";

export type ShareResult = "shared" | "saved" | "cancelled";

const SIZE = 1080;

export function renderCardBlob(model: CardModel): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas is not available"));
  drawCard(ctx, model, readPalette(), SIZE, readFont());
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image"))), "image/png"),
  );
}

function save(blob: Blob, filename: string, doc: Document): void {
  const url = URL.createObjectURL(blob);
  const a = doc.createElement("a");
  a.href = url;
  a.download = filename;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function shareOrSave(
  blob: Blob,
  filename: string,
  title: string,
  nav: Navigator = navigator,
  doc: Document = document,
): Promise<ShareResult> {
  const file = new File([blob], filename, { type: "image/png" });
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  save(blob, filename, doc);
  return "saved";
}
