// Browser side of the coach chat: posts the stored outcome and the conversation to /api/chat.
import { MAX_ASSISTANT_CHARS, MAX_TURNS } from "./limits";

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type ChatRequest = {
  techniqueId: string;
  mode: "single" | "consistency";
  outcome: unknown;
  profile?: unknown;
  turns: ChatTurn[];
};

export type ChatResult = { ok: true; reply: string } | { ok: false; message: string; status?: number };

const LOST = "Connection lost. Try again.";
const UNAVAILABLE = "The coach isn't available right now. Try again later.";

/** At most 20 turns: the first user message plus the newest ones, starting with an assistant turn so roles alternate. */
export function trimTurns(turns: ChatTurn[]): ChatTurn[] {
  const clipped = turns.map((t) => (t.role === "assistant" ? { ...t, text: t.text.slice(0, MAX_ASSISTANT_CHARS) } : t));
  if (clipped.length <= MAX_TURNS) return clipped;
  const tail = clipped.slice(-(MAX_TURNS - 1));
  while (tail[0]?.role === "user") tail.shift();
  return [clipped[0], ...tail];
}

async function readJson(res: Response): Promise<{ reply?: unknown; message?: unknown }> {
  try {
    const body: unknown = await res.json();
    return typeof body === "object" && body !== null ? body : {};
  } catch {
    return {};
  }
}

export async function sendChat(req: ChatRequest, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<ChatResult> {
  let res: Response;
  try {
    res = await fetchImpl("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...req, turns: trimTurns(req.turns) }),
    });
  } catch {
    return { ok: false, message: LOST };
  }
  const body = await readJson(res);
  if (res.ok && typeof body.reply === "string" && body.reply) return { ok: true, reply: body.reply };
  const message = typeof body.message === "string" && body.message ? body.message : UNAVAILABLE;
  return { ok: false, message, status: res.status };
}
