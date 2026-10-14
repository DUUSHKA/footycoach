// Draws a share card on a 2D canvas context from a plain model and the app's colour tokens.
import type { CardModel } from "./cardModel";

export type Palette = { bg: string; surface: string; text: string; muted: string; accent: string; border: string };

const TOKENS: [keyof Palette, string][] = [
  ["bg", "--color-bg"],
  ["surface", "--color-surface"],
  ["text", "--color-text"],
  ["muted", "--color-text-muted"],
  ["accent", "--color-accent"],
  ["border", "--color-border"],
];

// Used only when a token cannot be read (e.g. the stylesheet is not applied).
const FALLBACK_PALETTE: Palette = {
  bg: "#f7f8f7",
  surface: "#ffffff",
  text: "#111714",
  muted: "#5f6b65",
  accent: "#1F7A4D",
  border: "#dde2df",
};

const FALLBACK_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function readPalette(el: Element = document.documentElement): Palette {
  const css = getComputedStyle(el);
  return Object.fromEntries(TOKENS.map(([key, name]) => [key, css.getPropertyValue(name).trim() || FALLBACK_PALETTE[key]])) as Palette;
}

export function readFont(el: Element = document.documentElement): string {
  return getComputedStyle(el).getPropertyValue("--font-sans").trim() || FALLBACK_FONT;
}

export function drawCard(
  ctx: CanvasRenderingContext2D,
  model: CardModel,
  palette: Palette,
  size = 1080,
  font = FALLBACK_FONT,
): void {
  const u = size / 1080;
  const cx = size / 2;
  const text = (s: string, y: number, px: number, color: string, weight = "400", fit = false) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${Math.round(px * u)}px ${font}`;
    if (fit) ctx.fillText(s, cx, y * u, size - 120 * u);
    else ctx.fillText(s, cx, y * u);
  };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, 0, size, 24 * u);
  ctx.fillRect(0, size - 24 * u, size, 24 * u);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  text(model.technique, 150, 64, palette.text, "700", true);

  const ringY = 480 * u;
  const radius = 220 * u;
  const score = Math.min(100, Math.max(0, Number(model.scoreText) || 0));
  ctx.lineWidth = 36 * u;
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.arc(cx, ringY, radius, 0, Math.PI * 2);
  ctx.stroke();
  if (score > 0) {
    ctx.strokeStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(cx, ringY, radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * score) / 100);
    ctx.stroke();
  }
  text(model.scoreText, 480, 180, palette.text, "700");

  if (model.tierLabel) text(model.tierLabel, 790, 56, palette.accent, "700");
  if (model.subtitle) text(model.subtitle, 860, 40, palette.muted, "400", true);
  text(model.nameLine, 930, 40, palette.text, "400", true);
  text(model.dateLine, 985, 32, palette.muted);
  text("FootyCoach", 1038, 30, palette.accent, "700");
}
