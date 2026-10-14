# FootyCoach rewrite — phase 4b (coaching chat, technique diagram, drills and plan, share cards) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After an analysis the player can ask a coach follow-up questions, get a pro-comparison card from a frame of their clip, find drills and a weekly training plan, and share a result image — completing the spec's supporting features.

**Architecture:** Two new server routes (`/api/chat`, `/api/diagram`) build their prompts server-side from the stored analysis the browser sends and call a provider chosen in one config file: Anthropic (Claude) by default when `ANTHROPIC_API_KEY` is set, otherwise Gemini with the existing key. Drills and the plan are client screens over `content/drills.ts` and the Store's drill completions. Share cards are drawn on a canvas in the browser.

**Tech stack:** as before, plus `@anthropic-ai/sdk` (server only).

**Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` (Architecture: `/api/chat` builds its prompt server-side; Results screen item 6 "Ask your coach"; Build order item 4) and addendum (Claude for chat and diagrams). Old-app behaviour, prompts and bugs: `.superpowers/sdd/phase4-old-features-facts.md` sections 2, 3, 4, 6, 8. Claude API usage: run the `claude-api` skill (TypeScript) or read `@anthropic-ai/sdk` docs — never guess SDK calls.

## Global constraints

- Earlier global constraints hold (CLAUDE.md; phases 2–4a).
- Chat/diagram provider config lives only in `lib/engine/config/chat.ts` with `reviewBy` dates: `provider: "auto" | "anthropic" | "gemini"` (default `"auto"` = Anthropic when `ANTHROPIC_API_KEY` is set, else Gemini); Anthropic model `claude-opus-5-5`; Gemini model = `ENGINE_CONFIG.main.id`.
- Anthropic calls: `@anthropic-ai/sdk`, `client.messages.create`, no assistant prefill, adaptive thinking left at the model default (don't send `budget_tokens` or `disabled`), server-side refusal fallback enabled (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`) and `stop_reason` checked before reading content; `refusal` → "The coach can't answer that one. Try asking differently." Errors caught with the SDK's typed classes.
- Chat: max 600 output tokens; at most 20 prior turns and 1,000 characters per user message (longer → 400); answers "under 4 sentences unless a drill description is needed" (old rule). The prompt and API key never reach the browser; the browser sends the stored outcome, technique id, mode and profile, never prompt text.
- Diagram: one JPEG frame ≤ 300 KB base64, single-rep results only, structured JSON output validated with Zod.
- Copy: sentence case, no exclamation marks. Suggestion chips (old six, sentence case): "What should I watch for when I rewatch my video?", "What would make this a 90+?", "How does my technique compare to <pro>?", "What's the single most important thing to fix?", "Break down my ball contact", "Give me a drill for my weakest phase". For consistency results: "Why do my reps vary?", "Which rep should I copy?", "Give me a drill to make my reps more consistent".
- Drill completion is keyed by drill id (never list index); "Expert" difficulty is a first-class filter and colour (token).
- Weekly plan is deterministic for a given history snapshot and week: computed from records created before the Monday of the current week, so it does not reshuffle during the week.
- Share card: 1080×1080 PNG drawn on canvas, colours read from CSS tokens at draw time (no hex in `app/` or `components/`); shows technique, score, tier, closest pro (single), profile name and level, date, "FootyCoach". Share via `navigator.share` only when `navigator.canShare({ files })` is true; a user cancel (`AbortError`) does nothing; otherwise "Save image" downloads.

## Review focus

1. **Coach API key missing or provider down:** the chat shows "The coach isn't available right now. Try again later." (no key text, no stack), logs to the crash log, and the results screen still works. Test in Task 2 and Task 3.
2. **A long conversation or pasted wall of text:** turns over 20 are trimmed (oldest first, keeping the first user message) and a message over 1,000 characters is rejected with "That message is too long." before any model call. Test in Task 2.
3. **Diagram model returns invalid JSON or the frame capture fails (CORS/blank canvas):** readable message, no crash, button stays usable. Test in Task 4.
4. **Drill list changes after content edits:** completions keyed by id survive reordering; completions for removed drill ids are ignored. Test in Task 5.
5. **Share on a desktop browser without file sharing, or the user cancels the share sheet:** falls back to download only when sharing is unsupported; cancel does nothing. Test in Task 7.

---

### Task 1: Chat providers and config

**Files:** Create `lib/engine/config/chat.ts`, `lib/engine/chat/providers.ts`, `tests/engine/chat-providers.test.ts`; add dependency `@anthropic-ai/sdk`.

**Interfaces — Produces:**

```ts
type ChatProvider = "anthropic" | "gemini"
resolveProvider(env?: NodeJS.ProcessEnv): ChatProvider | null       // null = no key for any provider
interface ChatTurn { role: "user" | "assistant"; text: string }
interface ImageInput { mediaType: "image/jpeg"; base64: string }
type ProviderResult<T> = { ok: true; value: T } | { ok: false; kind: "unavailable" | "refusal" | "bad_output" | "error"; detail: string }
chatText(args: { system: string; turns: ChatTurn[]; maxTokens: number }, deps?): Promise<ProviderResult<string>>
chatJson<T>(args: { system: string; text: string; image?: ImageInput; schema: z.ZodType<T>; maxTokens: number }, deps?): Promise<ProviderResult<T>>
```

Anthropic path per Global constraints (structured output via the SDK's documented structured-outputs API for `chatJson`); Gemini path reuses the existing REST pattern (`x-goog-api-key`, `responseJsonSchema` for JSON, inline JPEG part for images). `deps` injects the SDK client / fetch for tests.

- [ ] **Step 1: Failing tests:** `resolveProvider` picks anthropic with both keys, gemini with only the Gemini key, null with none, and honours an explicit config; Anthropic call sends model `claude-opus-5-5`, the fallbacks beta, no prefill; `refusal` stop reason → `kind: "refusal"`; Anthropic 401 → `unavailable`; Gemini text path concatenates text parts; `chatJson` invalid JSON → `bad_output`; detail never contains the key.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(engine): add chat providers`.

### Task 2: Coach prompt and `/api/chat`

**Files:** Create `lib/engine/chat/coachPrompt.ts`, `app/api/chat/route.ts`, tests.

**Interfaces — Produces:** `coachSystemPrompt(input: { techniqueId; mode: "single" | "consistency"; outcome: StoredResult | StoredConsistencyResult; profile?: Profile }): string` (old 19-part order for single, an equivalent list for consistency; includes the real profile name, level and position — old bug; pro name/style/cues from server content via `matchedProId`). `POST /api/chat` body `{ techniqueId, mode, outcome, profile?, turns: ChatTurn[] }` (Zod; `outcome` validated against the result schemas) → `{ reply }` | `{ message }` (400/503).

- [ ] **Step 1: Failing tests:** prompt includes score, summary, each improvement, replay cues with times, the profile's level and name, and the 4-sentence rule; consistency prompt includes reps and varianceAnalysis; route rejects a 1,001-character message with "That message is too long."; 25 turns are trimmed to 20 keeping the first; provider `unavailable` → 503 "The coach isn't available right now. Try again later."; refusal → its message; the response body never contains the system prompt.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(api): add coaching chat route`.

### Task 3: "Ask your coach" on the results screen

**Files:** Create `app/results/[id]/coach/*` (CoachChat + css), `lib/coach/sendChat.ts`; modify the single and consistency results bodies; tests.

A secondary "Ask your coach" button below the collapsed sections opens the chat in place: suggestion chips (tap fills the input, doesn't send), message list (aria-live polite for replies), input with a send button (Enter sends, Shift+Enter newline), a quiet "Thinking…" state, errors as a message bubble. Not persisted across reloads (old parity). Chat errors and their detail go to the crash log.

- [ ] **Step 1: Failing tests:** button opens the chat; chips fill the input; sending posts the stored outcome, mode, technique and profile and renders the reply; 503 shows the unavailable message; the input is disabled while waiting; consistency results show the consistency chips.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(results): add ask your coach chat`.

### Task 4: Technique diagram

**Files:** Create `lib/engine/chat/diagram.ts` (prompt + Zod schema), `app/api/diagram/route.ts`, `lib/video/captureFrame.ts`, `app/results/[id]/diagram/*`; tests.

Schema: `{ title: string; checkpoints: { label: "Plant foot" | "Hip position" | "Contact point" | "Follow-through" | "Body shape" | "Head position"; proTechnique: string; playerFocus: string; phase: string; score: int 0–100 }[6]; keyDifference: string; visualCue: string }`. Collapsed Section "Compare with <pro short name>" on single results with a stored clip: "Capture this frame" (from the VideoPlayer's current time, canvas width 640, JPEG 0.85) → thumbnail → "Compare with <pro>" → card with all six checkpoints (label, score, pro technique, what to focus on), key difference and "Feel: <visual cue>". Server builds the prompt from server content (pro mechanics and first four cues) plus the phase scores the browser sends.

- [ ] **Step 1: Failing tests:** schema rejects 5 checkpoints; route rejects a frame over 300 KB and a non-JPEG; prompt includes pro mechanics, cues and weak phases (< 65); provider `bad_output` → "Couldn't build the comparison. Try another frame."; component renders six checkpoints including player focus; capture failure shows "Couldn't capture this frame."
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(results): add technique comparison card`.

### Task 5: Drill library with completions

**Files:** Create `app/drills/page.tsx` + views + css, `lib/drills/library.ts` (pure: filter, by technique, difficulty order Beginner < Intermediate < Advanced < Expert); modify `lib/store/store.ts` (`drills.uncomplete(drillId, day)`), `components/ui/BottomNav.tsx` (Train, Drills, Progress, Profile), `app/technique/[id]/*` (collapsed "Drills for this technique" with up to 4); tests.

Screen: tabs "Plan" and "Library" (Plan arrives in Task 6 — render "Your weekly plan is coming soon." until then). Library: category tabs, difficulty filter (All, Beginner, Intermediate, Advanced, Expert), cards with name, difficulty, sets × reps, setup ("No setup needed" for "None"), description, the techniques it trains (links), and a toggle "Done today" / "Mark done today" writing a completion for today's local date; card shows "Done 3 times · last 13 Oct 2026".

- [ ] **Step 1: Failing tests:** filter by difficulty incl. Expert; completion keyed by drill id survives a reorder; toggling today twice removes today's completion only; unknown drill ids in completions are ignored; technique page lists its drills; nav shows four items.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(drills): add drill library with completions`.

### Task 6: Weekly training plan

**Files:** Create `lib/drills/plan.ts` (pure), `app/drills/PlanTab.tsx`; tests.

`weeklyPlan(records, drills, index, weekStart: Date, profile?): PlanDay[]` (Mon–Sun): focus list = trained techniques with the lowest best scores (up to 6, from records created before `weekStart`) then untrained techniques (up to 3, prefer the profile's level-appropriate difficulty); six active days cycle through the focus list, each with up to two drills for that technique and one general drill from the same category (deterministic by week); Sunday is rest ("Rest and recovery"). With no history: three level-appropriate techniques from different categories. UI: day cards, today marked, each drill toggles today's completion (Task 5 store), "Focus: <technique>" links to the technique page.

- [ ] **Step 1: Failing tests:** same input and week → identical plan; a session added during the week doesn't change it; next week does; Sunday rest; no-history fallback picks three categories; completions show on today's card.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(drills): add weekly training plan`.

### Task 7: Share cards

**Files:** Create `lib/share/drawCard.ts` (canvas drawing from a plain card model + a token palette), `lib/share/shareImage.ts`, `app/results/[id]/ShareButton.tsx`; tests.

`cardModel(record, profile, proName?)` → `{ technique, scoreText, tierLabel?, subtitle, nameLine, dateLine }`; `readPalette(el)` reads `--color-*` tokens via `getComputedStyle`; `drawCard(ctx, model, palette, size = 1080)`; `shareOrSave(blob, filename, title)` returns `"shared" | "saved" | "cancelled"`. Secondary "Share" button on ok single and consistency results.

- [ ] **Step 1: Failing tests:** cardModel uses the real profile name and level (old bug), consistency uses the consistency score and rating; drawCard calls fillText with the technique and score (mock 2D context); shareOrSave: canShare false → saved via an anchor click; AbortError → cancelled with no download; success → shared.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(results): add share card`.

---

## Not in this plan

Sequence mode and the shot analyser (phase 5). Persisting chat transcripts.
