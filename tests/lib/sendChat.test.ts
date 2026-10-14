import { expect, it, vi } from "vitest";
import { sendChat, trimTurns } from "@/lib/coach/sendChat";

const base = {
  techniqueId: "inside_foot_curl",
  mode: "single" as const,
  outcome: { status: "ok", result: {} },
  turns: [{ role: "user" as const, text: "hi" }],
};
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

it("posts the body as JSON and returns the reply", async () => {
  const f = reply({ reply: "Keep your head down." });
  expect(await sendChat(base, f)).toEqual({ ok: true, reply: "Keep your head down." });
  const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/chat");
  expect(init.method).toBe("POST");
  expect(JSON.parse(init.body as string)).toMatchObject({ techniqueId: "inside_foot_curl", mode: "single" });
});

it("returns the route message with its status on a non-OK response", async () => {
  expect(await sendChat(base, reply({ message: "The coach isn't available right now. Try again later." }, 503))).toEqual({
    ok: false,
    message: "The coach isn't available right now. Try again later.",
    status: 503,
  });
});

it("falls back to the unavailable message when the body has none", async () => {
  const f = vi.fn(async () => new Response("oops", { status: 500 }));
  expect(await sendChat(base, f)).toMatchObject({
    ok: false,
    message: "The coach isn't available right now. Try again later.",
    status: 500,
  });
});

it("reports a lost connection", async () => {
  const f = vi.fn(async () => {
    throw new TypeError("Failed to fetch");
  });
  expect(await sendChat(base, f)).toEqual({ ok: false, message: "Connection lost. Try again." });
});

it("keeps the first turn and the newest ones so at most 20 are sent", () => {
  const turns = Array.from({ length: 30 }, (_, i) => ({
    role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
    text: `t${i}`,
  }));
  const out = trimTurns(turns);
  expect(out).toHaveLength(20);
  expect(out[0].text).toBe("t0");
  expect(out.at(-1)?.text).toBe("t29");
  expect(out[1].text).toBe("t11");
  out.slice(1).forEach((t, i) => expect(t.role).toBe(i % 2 === 0 ? "assistant" : "user"));
  expect(out.every((t, i) => i === 0 || t.role !== out[i - 1].role)).toBe(true);
  expect(trimTurns(turns.slice(0, 5))).toHaveLength(5);
});

it("clips long assistant turns to 4,000 characters", () => {
  const turns = [
    { role: "user" as const, text: "q" },
    { role: "assistant" as const, text: "a".repeat(5000) },
    { role: "user" as const, text: "q2" },
  ];
  expect(trimTurns(turns)[1].text).toHaveLength(4000);
});
