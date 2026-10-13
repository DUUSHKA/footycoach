import "server-only";
import { z } from "zod";
import { getPlayer, getPros, getTechnique } from "@/content";
import { ENGINE_CONFIG } from "@/lib/engine/config/models";
import { generateJson } from "@/lib/engine/gemini";
import { runAnalysis, type AnalyzeInput } from "@/lib/engine/run";
import { ProfileSchema } from "@/lib/store/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

const GEMINI_FILES_ORIGIN = "https://generativelanguage.googleapis.com/";

const num = z.number().nullable();
const MeasurementsSchema = z.object({
  actionTimeSec: z.number(),
  torsoLeanSetup: num,
  torsoLeanAction: num,
  torsoLeanFollow: num,
  leftKneeAction: num,
  rightKneeAction: num,
  twistAction: num,
  armSpreadAction: num,
  headTiltAction: num,
  framesTracked: z.number(),
  framesTotal: z.number(),
});

const AnalyzeSchema = z.object({
  mode: z.enum(["single", "consistency"]),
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
});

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
      content: { getTechnique, getPros, getPlayer },
    });
    return Response.json({ outcome });
  } catch (e) {
    console.error("analyze failed", e);
    return Response.json({ message: "Something went wrong. Try again." }, { status: 500 });
  }
}
