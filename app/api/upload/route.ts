import "server-only";
import { uploadToGemini } from "@/lib/engine/files";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 200_000_000;
const msg = (message: string, status: number) => Response.json({ message }, { status });

export async function POST(req: Request): Promise<Response> {
  const bytes = Number(req.headers.get("content-length"));
  if (!Number.isInteger(bytes) || bytes <= 0) return msg("Couldn't read the clip size. Try again.", 400);
  if (bytes > MAX_BYTES) return msg("That clip is too large. Use a shorter or lower-quality clip.", 413);
  const mimeType = req.headers.get("content-type") ?? "";
  if (!mimeType.startsWith("video/")) return msg("That file isn't a video.", 415);
  if (!req.body) return msg("Couldn't read the clip. Try again.", 400);

  try {
    const r = await uploadToGemini(req.body, { bytes, mimeType });
    if (!r.ok) return msg(r.message, 502);
    return Response.json({ fileUri: r.fileUri, mimeType: r.mimeType, expiresAt: r.expiresAt });
  } catch (e) {
    console.error("upload failed", e);
    return msg("Something went wrong. Try again.", 500);
  }
}
