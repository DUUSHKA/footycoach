import "server-only";
import { z } from "zod";
import { getTechnique } from "@/content";
import { MAX_FRAME_BASE64 } from "@/lib/coach/limits";
import { DiagramSchema, diagramSystemPrompt, diagramUserText } from "@/lib/engine/chat/diagram";
import { chatJson } from "@/lib/engine/chat/providers";
import { DIAGRAM_MAX_TOKENS, resolveProvider } from "@/lib/engine/config/chat";

export const runtime = "nodejs";
export const maxDuration = 60;

// The frame plus a small JSON envelope; anything larger is not a legitimate request.
const MAX_BODY_CHARS = MAX_FRAME_BASE64 + 20_000;
const BAD = { message: "That request wasn't valid." };
const NOT_JPEG = { message: "That image isn't supported." };
const TOO_BIG = { message: "That frame is too large." };
const BAD_OUTPUT = { message: "Couldn't build the comparison. Try another frame." };
const UNAVAILABLE = { message: "The comparison isn't available right now. Try again later." };
const REFUSED = { message: "The comparison can't be made for this frame. Try another frame." };

const BodySchema = z.object({
  techniqueId: z.string().min(1),
  proId: z.string().min(1),
  phaseScores: z.record(z.string(), z.number()),
  image: z.object({ mediaType: z.string(), base64: z.string().min(1) }),
});

export async function POST(req: Request): Promise<Response> {
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_CHARS) return Response.json(TOO_BIG, { status: 413 });
    raw = JSON.parse(text);
  } catch {
    return Response.json(BAD, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return Response.json(BAD, { status: 400 });
  const { image, ...input } = parsed.data;
  if (image.mediaType !== "image/jpeg") return Response.json(NOT_JPEG, { status: 400 });
  if (image.base64.length > MAX_FRAME_BASE64) return Response.json(TOO_BIG, { status: 413 });
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image.base64)) return Response.json(NOT_JPEG, { status: 400 });
  // The browser's phase names are untrusted: keep only the technique's own phases (at most 12).
  const phases = new Set(getTechnique(input.techniqueId)?.phases);
  const phaseScores = Object.fromEntries(Object.entries(input.phaseScores).filter(([name]) => phases.has(name)).slice(0, 12));
  const text = diagramUserText({ ...input, phaseScores });
  if (!text) return Response.json(BAD, { status: 400 });
  if (!resolveProvider()) return Response.json(UNAVAILABLE, { status: 503 });

  try {
    const r = await chatJson({
      system: diagramSystemPrompt(),
      text,
      image: { mediaType: "image/jpeg", base64: image.base64 },
      schema: DiagramSchema,
      maxTokens: DIAGRAM_MAX_TOKENS,
    });
    if (r.ok) return Response.json({ diagram: r.value });
    console.error("diagram failed", r.kind, r.detail);
    if (r.kind === "bad_output") return Response.json(BAD_OUTPUT, { status: 502 });
    if (r.kind === "refusal") return Response.json(REFUSED, { status: 422 });
    return Response.json(UNAVAILABLE, { status: 503 });
  } catch (e) {
    console.error("diagram failed", e instanceof Error ? e.message : "unknown error");
    return Response.json(UNAVAILABLE, { status: 503 });
  }
}
