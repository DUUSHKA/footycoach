"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { sendChat, type ChatTurn } from "@/lib/coach/sendChat";
import type { Store } from "@/lib/store/store";
import { CONSISTENCY_CHIPS, SINGLE_CHIPS } from "./chips";
import styles from "./coach.module.css";

type Props = { mode: "single" | "consistency"; techniqueId: string; outcome: unknown; proName?: string; storeP?: Promise<Store>;
  /** Secondary when the screen already has a primary action (the refilm card's "Film again"). */
  sendVariant?: "primary" | "secondary";
};
/** `failed` messages are shown but never sent back as history. */
type Message = ChatTurn & { failed?: boolean };

const MAX_CHARS = 1000;

const composing = (e: React.KeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;
/** Enter sends only with a mouse or keyboard; on touch screens it inserts a newline. */
const finePointer = () => typeof window.matchMedia !== "function" || window.matchMedia("(pointer: fine)").matches;

/** "Ask your coach": opens in place, answers come from /api/chat, nothing is kept after a reload. */
export function CoachChat({ mode, techniqueId, outcome, proName, storeP, sendVariant = "primary" }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!waiting && refocus.current) {
      refocus.current = false;
      input.current?.focus();
    }
  }, [waiting]);

  if (!open) {
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Ask your coach
        </Button>
      </div>
    );
  }

  const chips = mode === "consistency" ? CONSISTENCY_CHIPS : SINGLE_CHIPS(proName ?? "the pro");

  async function logFailure(message: string, status?: number) {
    try {
      const store = await storeP;
      await store?.crashLog.add("coach-chat", status ? `${message} (status ${status})` : message);
    } catch {
      // The crash log is best effort; the user already sees the error.
    }
  }

  async function submit() {
    const text = draft.trim();
    if (!text || waiting) return;
    const history: ChatTurn[] = [...messages.filter((m) => !m.failed), { role: "user", text }];
    setMessages((m) => [...m, { role: "user", text }]);
    setDraft("");
    setWaiting(true);
    refocus.current = true;
    let profile: unknown;
    try {
      profile = await (await storeP)?.profile.get();
    } catch {
      profile = undefined;
    }
    const res = await sendChat({ techniqueId, mode, outcome, profile, turns: history });
    if (res.ok) {
      setMessages((m) => [...m, { role: "assistant", text: res.reply }]);
    } else {
      // Mark the question as failed too, so the next request starts from the last good turn.
      setMessages((m) => [
        ...m.map((x, i) => (i === m.length - 1 ? { ...x, failed: true } : x)),
        { role: "assistant", text: res.message, failed: true },
      ]);
      setDraft((d) => d || text);
      await logFailure(res.message, res.status);
    }
    setWaiting(false);
  }

  return (
    <div className={styles.coach} role="group" aria-label="Ask your coach">
      <div className={styles.chips}>
        {chips.map((chip) => (
          <button key={chip} type="button" className={styles.chip} disabled={waiting} onClick={() => setDraft(chip)}>
            {chip}
          </button>
        ))}
      </div>
      <ul className={styles.messages} role="log" aria-live="polite" aria-label="Conversation">
        {messages.map((m, i) => (
          <li key={i} className={`${styles.message} ${m.role === "user" ? styles.user : ""}`}>
            <span className={styles.role}>{m.role === "user" ? "You" : "Coach"}</span>
            <p className={styles.text}>{m.text}</p>
          </li>
        ))}
      </ul>
      {waiting ? (
        <p className={styles.status} role="status">
          Thinking…
        </p>
      ) : null}
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className={styles.label} htmlFor="coach-question">
          Your question
        </label>
        <textarea
          id="coach-question"
          ref={input}
          className={styles.input}
          value={draft}
          maxLength={MAX_CHARS}
          rows={3}
          disabled={waiting}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !composing(e) && finePointer()) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <Button variant={sendVariant} type="submit" disabled={waiting || !draft.trim()}>
          Send
        </Button>
      </form>
    </div>
  );
}
