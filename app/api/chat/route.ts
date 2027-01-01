import "server-only";
import { z } from "zod";
import { getTechnique } from "@/content";
import { coachSystemPrompt } from "@/lib/engine/chat/coachPrompt";
import { MAX_ASSISTANT_CHARS, MAX_TURNS, MAX_USER_CHARS } from "@/lib/coach/limits";
import type { ChatTurn } from "@/lib/coach/sendChat";
import { chatText } from "@/lib/engine/chat/providers";
import { CHAT_EFFORT, CHAT_MAX_TOKENS, resolveProvider } from "@/lib/engine/config/chat";
import { ConsistencyResultSchema } from "@/lib/engine/consistency/result";
import { MeasurementsSchema } from "@/lib/engine/measurementsSchema";
import { SingleResultSchema } from "@/lib/engine/result";
import { ProfileSchema } from "@/lib/store/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_CHARS = 200_000;
const BAD = { message: "That request wasn't valid." };
const TOO_LONG = { message: "That message is too long." };
const UNAVAILABLE = { message: "The coach isn't available right now. Try again later." };
const REFUSED = { message: "The coach can't answer that one. Try asking differently." };

const SingleStored = SingleResultSchema.extend({
  proScores: z.record(z.string(), z.number()).optional(),
  matchedProId: z.string().optional(),
  measurements: MeasurementsSchema.optional(),
});
const ConsistencyStored = ConsistencyResultSchema.partial({ topFix: true }).extend({ sessionScore: z.number() });

const outcome = <R extends z.ZodType>(result: R) => z.object({ status: z.enum(["ok", "refilm"]), result });

const common = {
  techniqueId: z.string().min(1),
  profile: ProfileSchema.optional(),
  turns: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string() })).min(1),
};
const ChatSchema = z.discriminatedUnion("mode", [
  z.object({ ...common, mode: z.literal("single"), outcome: outcome(SingleStored) }),
  z.object({ ...common, mode: z.literal("consistency"), outcome: outcome(ConsistencyStored) }),
]);

/**
 * Merge consecutive same-role turns, start at the first user turn, and when too long keep it
 * plus the newest turns beginning with an assistant reply so roles alternate.
 */
function prepare(turns: ChatTurn[]): ChatTurn[] {
  const merged: ChatTurn[] = [];
  for (const t of turns) {
    const last = merged.at(-1);
    if (last && last.role === t.role) last.text += `
${t.text}`;
    else merged.push({ ...t });
  }
  while (merged[0]?.role === "assistant") merged.shift();
  if (merged.length <= MAX_TURNS) return merged;
  const tail = merged.slice(-(MAX_TURNS - 1));
  while (tail[0]?.role === "user") tail.shift();
  return [merged[0], ...tail];
}

export async function POST(req: Request): Promise<Response> {
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_CHARS) return Response.json(BAD, { status: 400 });
    raw = JSON.parse(text);
  } catch {
    return Response.json(BAD, { status: 400 });
  }
  const parsed = ChatSchema.safeParse(raw);
  if (!parsed.success || !getTechnique(parsed.data.techniqueId) || parsed.data.turns.at(-1)?.role !== "user") {
    return Response.json(BAD, { status: 400 });
  }
  const data = parsed.data;
  if (data.turns.some((t) => t.role === "assistant" && t.text.length > MAX_ASSISTANT_CHARS)) {
    return Response.json(BAD, { status: 400 });
  }
  if (data.turns.some((t) => t.role === "user" && t.text.length > MAX_USER_CHARS)) {
    return Response.json(TOO_LONG, { status: 400 });
  }
  if (!resolveProvider()) return Response.json(UNAVAILABLE, { status: 503 });

  try {
    const system = coachSystemPrompt({
      techniqueId: data.techniqueId,
      mode: data.mode,
      outcome: data.outcome.result,
      profile: data.profile,
    });
    const r = await chatText({ system, turns: prepare(data.turns), maxTokens: CHAT_MAX_TOKENS, effort: CHAT_EFFORT });
    if (r.ok) return Response.json({ reply: r.value });
    console.error("chat failed", r.kind, r.detail);
    return r.kind === "refusal"
      ? Response.json(REFUSED, { status: 422 })
      : Response.json(UNAVAILABLE, { status: 503 });
  } catch (e) {
    console.error("chat failed", e instanceof Error ? e.message : "unknown error");
    return Response.json(UNAVAILABLE, { status: 503 });
  }
}
