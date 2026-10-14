// Browser side of the coach chat: posts the stored outcome and the conversation to /api/chat.
export type ChatTurn = { role: "user" | "assistant"; text: string };

export type ChatRequest = {
  techniqueId: string;
  mode: "single" | "consistency";
  outcome: unknown;
  profile?: unknown;
  turns: ChatTurn[];
};

export type ChatResult = { ok: true; reply: string } | { ok: false; message: string; status?: number };

const MAX_TURNS = 20;
const LOST = "Connection lost. Try again.";
const UNAVAILABLE = "The coach isn't available right now. Try again later.";

/** At most 20 turns: the first user message plus the newest ones (the route trims too). */
export function trimTurns(turns: ChatTurn[]): ChatTurn[] {
  return turns.length <= MAX_TURNS ? turns : [turns[0], ...turns.slice(-(MAX_TURNS - 1))];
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
