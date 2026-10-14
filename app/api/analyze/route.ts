import "server-only";
import { z } from "zod";
import { getPlayer, getPros, getTechnique, listTechniques } from "@/content";
import { MeasurementsSchema } from "@/lib/engine/measurementsSchema";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import { generateJson } from "@/lib/engine/gemini";
import { runAnalysis, type AnalyzeInput } from "@/lib/engine/run";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { SHOT_ID, SHOT_MODES } from "@/lib/shot/ids";
import { ProfileSchema } from "@/lib/store/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

const GEMINI_FILES_ORIGIN = "https://generativelanguage.googleapis.com/";

const AnalyzeSchema = z.object({
  mode: z.enum(["single", "consistency", "sequence", "shot"]),
  techniqueId: z.string().min(1),
  // Only Gemini file URIs: the server never fetches an arbitrary URL on the client's behalf.
  fileUri: z.url().refine((u) => u.startsWith(GEMINI_FILES_ORIGIN)),
  mimeType: z.string().startsWith("video/"),
  durationSec: z.number().nullable(),
  measurements: MeasurementsSchema.nullable(),
  profile: ProfileSchema.optional(),
  previous: z
    .object({ score: z.number(), createdAt: z.string(), nextStep: z.string().optional(), count: z.number() })
    .optional(),
  // Sequence mode only: ordered catalogue ids, duplicates allowed.
  hints: z
    .array(z.string().refine((id) => getTechnique(id) !== undefined))
    .max(8)
    .optional(),
  // Shot mode only (required there): distance in metres, 3–50 yd, or null when not given.
  shot: z
    .object({ mode: z.enum(SHOT_MODES), distanceM: z.number().min(2.7).max(46).nullable() })
    .optional(),
})
  // Sequence and shot clips are stored under their sentinel ids, never a catalogue technique.
  .refine((b) => (b.mode === "sequence") === (b.techniqueId === SEQUENCE_ID))
  .refine((b) => (b.mode === "shot") === (b.techniqueId === SHOT_ID))
  .refine((b) => (b.mode === "shot") === (b.shot !== undefined));

export async function POST(req: Request): Promise<Response> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return Response.json({ message: "That request wasn't valid." }, { status: 400 });
  }
  const parsed = AnalyzeSchema.safeParse(raw);
  if (!parsed.success) return Response.json({ message: "That request wasn't valid." }, { status: 400 });

  try {
    const { outcome } = await runAnalysis(parsed.data as AnalyzeInput, {
      generate: generateJson,
      config: ENGINE_CONFIG,
      content: { getTechnique, getPros, getPlayer, listTechniques },
    });
    return Response.json({ outcome });
  } catch (e) {
    console.error("analyze failed", e);
    return Response.json({ message: "Something went wrong. Try again." }, { status: 500 });
  }
}
