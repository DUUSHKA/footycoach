import { beforeEach, describe, expect, it, vi } from "vitest";
import { consistency, profile, single } from "../engine/coach-fixtures";

const chatText = vi.fn();
const resolveProvider = vi.fn();
vi.mock("@/lib/engine/chat/providers", () => ({ chatText: (...a: unknown[]) => chatText(...a) }));
vi.mock("@/lib/engine/config/chat", async (orig) => ({
  ...(await orig<typeof import("@/lib/engine/config/chat")>()),
  resolveProvider: () => resolveProvider(),
}));
import { POST } from "@/app/api/chat/route";

const post = (body: unknown) => POST(new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify(body) }));
const body = (over: Record<string, unknown> = {}) => ({
  techniqueId: "inside_foot_curl",
  mode: "single",
  outcome: { status: "ok", result: single },
  profile,
  turns: [{ role: "user", text: "What next?" }],
  ...over,
});
const UNAVAILABLE = "The coach isn't available right now. Try again later.";

beforeEach(() => {
  chatText.mockReset();
  resolveProvider.mockReset();
  resolveProvider.mockReturnValue("anthropic");
  chatText.mockResolvedValue({ ok: true, value: "Work on your plant foot." });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/chat", () => {
  it("replies and calls chatText with the budget, effort and a system prompt", async () => {
    const res = await post(body());
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ reply: "Work on your plant foot." });
    expect(text).not.toContain("elite soccer coach");
    const args = chatText.mock.calls[0][0];
    expect(args).toMatchObject({ maxTokens: 4000, effort: "low" });
    expect(args.system).toContain("Sam");
  });

  it("accepts a refilm outcome and a consistency outcome", async () => {
    expect((await post(body({ outcome: { status: "refilm", result: single } }))).status).toBe(200);
    const c = await post(body({ mode: "consistency", outcome: { status: "ok", result: consistency } }));
    const older = { ...consistency, topFix: undefined };
    const o = await post(body({ mode: "consistency", outcome: { status: "ok", result: older } }));
    expect(o.status).toBe(c.status);
    expect(c.status).toBe(200);
    expect(chatText.mock.calls[1][0].system).toContain("Fatigue shows by rep two.");
  });

  it("400s on bad bodies", async () => {
    const bad = [
      body({ turns: [] }),
      body({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "b" }] }),
      body({ outcome: { status: "ok", result: { overallScore: 5 } } }),
      body({ mode: "consistency" }),
      body({ techniqueId: "nope" }),
    ];
    for (const b of bad) {
      const res = await post(b);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ message: "That request wasn't valid." });
    }
    expect(chatText).not.toHaveBeenCalled();
  });

  it("400s on a 1,001-character user message but allows 1,000", async () => {
    const res = await post(body({ turns: [{ role: "user", text: "x".repeat(1001) }] }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ message: "That message is too long." });
    expect((await post(body({ turns: [{ role: "user", text: "x".repeat(1000) }] }))).status).toBe(200);
  });

  it("trims 25 turns to 20, keeping the first", async () => {
    const turns = Array.from({ length: 25 }, (_, i) => ({ role: i % 2 === 0 ? "user" : "assistant", text: `t${i}` }));
    await post(body({ turns }));
    const sent = chatText.mock.calls[0][0].turns;
    expect(sent).toHaveLength(19);
    expect(sent[0].text).toBe("t0");
    expect(sent[1].text).toBe("t7");
    expect(sent.map((t: { role: string }) => t.role).every((r: string, i: number) => r === (i % 2 === 0 ? "user" : "assistant"))).toBe(true);
    expect(sent.at(-1).text).toBe("t24");
  });

  it("400s on an oversized assistant turn or body, and merges same-role turns", async () => {
    const long = body({ turns: [{ role: "user", text: "a" }, { role: "assistant", text: "y".repeat(4001) }, { role: "user", text: "b" }] });
    expect((await post(long)).status).toBe(400);
    const many = Array.from({ length: 90 }, (_, i) => ({ role: i % 2 === 0 ? "user" : "assistant", text: "q".repeat(i % 2 === 0 ? 1000 : 4000) }));
    expect((await post(body({ turns: [...many, { role: "user", text: "last" }] }))).status).toBe(400);
    await post(body({ turns: [{ role: "assistant", text: "hi" }, { role: "user", text: "a" }, { role: "user", text: "b" }] }));
    expect(chatText.mock.calls[0][0].turns).toEqual([{ role: "user", text: "a\nb" }]);
  });

  it("503s with no provider", async () => {
    resolveProvider.mockReturnValue(null);
    const res = await post(body());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ message: UNAVAILABLE });
    expect(chatText).not.toHaveBeenCalled();
  });

  it.each(["unavailable", "error", "bad_output"])("503s on %s without leaking detail", async (kind) => {
    chatText.mockResolvedValue({ ok: false, kind, detail: "SECRET DETAIL" });
    const res = await post(body());
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ message: UNAVAILABLE });
    expect(text).not.toContain("SECRET");
  });

  it("422s on a refusal", async () => {
    chatText.mockResolvedValue({ ok: false, kind: "refusal", detail: "x" });
    const res = await post(body());
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ message: "The coach can't answer that one. Try asking differently." });
  });

  it("503s when chatText throws", async () => {
    chatText.mockRejectedValue(new Error("boom"));
    expect((await post(body())).status).toBe(503);
  });
});
