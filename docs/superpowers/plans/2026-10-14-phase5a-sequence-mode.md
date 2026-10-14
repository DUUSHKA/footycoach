# FootyCoach rewrite — phase 5a (sequence mode) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player films several different techniques back to back in one clip. The app finds each technique, maps it to the catalogue, scores it, scores the transitions between techniques and rates the overall flow. The result is saved to history, unlike the old app.

**Architecture:** Sequence is a third `ModeConfig` run by the same `runAnalysis`. It differs from single and consistency in one way: the clip is not one chosen technique. The mode config therefore says it needs no technique (`needsTechnique: false`). `runAnalysis` then uses a fixed placeholder technique and puts the whole catalogue, plus the player's optional ordered hints, into the prompt context.

The result schema's `techniqueId` is an enum of the catalogue ids, so the model can only return real techniques. The mode runs the slow-motion pre-check only. It has no pros, no measurements and no level boost, and uses the confidence gate.

Records are stored with `mode: "sequence"` and the sentinel `techniqueId: "sequence"`. `scoreOf` stays `null` for them, so stats, badges, the level recommendation, compare and the training plan ignore them. They appear in their own Progress block and open in a sequence results view.

**Tech stack:** as phases 2–4 (Next 16.1, React 19, TS strict, Zod 4, idb, Vitest).

**References:**
- **Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` (Analysis engine; Build order item 5).
- **Old-app facts:** `.superpowers/sdd/phase5-old-features-facts.md`, section A. Read it instead of `old/` unless a detail is missing.
- **Patterns to copy:** the phase 3 plan (`2026-10-13-phase3-consistency-mode.md`) and its code (`lib/engine/consistency/*`, `lib/results/consistencyView.ts`, `app/results/[id]/consistency/*`).

## Global constraints

- **Earlier constraints:** all phase 1–4 global constraints and rulings hold (CLAUDE.md, earlier plans). In particular:
  - TDD.
  - Tokens only in CSS.
  - Prompts stay on the server.
  - `npm test` and `npm run build` pass before each commit.
- **Clip limits:** same as single (200 MB, 60 s). The fps table applies unchanged.
- **Number of techniques:**
  - 1–10 techniques per result (schema `maxItems: 10`).
  - The prompt says 2–6 work best.
  - One detected technique is still a valid result, with no transitions.
- **Hints:**
  - Optional, at most 8, ordered, duplicates allowed.
  - Each must be a catalogue technique id; the API returns 400 otherwise.
  - The prompt treats them as a guide only: "use them as the main guide, include techniques that are not listed, and never score a listed technique you cannot see".
- **Generic phases:** each technique gets five phase scores: `approach`, `execution`, `followThrough`, `bodyShape`, `timing`. Display labels are "Approach", "Execution", "Follow-through", "Body shape", "Timing".
- **Labels:**
  - Quality: `"clean" | "decent" | "rough" | "poor"`.
  - Transition quality: `"excellent" | "smooth" | "hesitant" | "poor"`.
  - Sequence rating: `"beginner" | "developing" | "competent" | "advanced" | "elite"`.
  - Times use the format `"m:ss.s"`, as in phase 2.
- **Level:** no level boost or floors. The profile level only sets expectations in the prompt.
- **Confidence gate:** below 50 → refilm, with the sequence filming tips:
  - "Film side-on at waist height, 3–5 m away."
  - "Keep your whole body and the ball in frame the whole time."
  - "Do 2–6 techniques back to back, with a short pause between them."
  - "Film in good light."
- **No pro-style matching** (the old app made one extra full-video call per technique). Instead, each detected technique gets a link to analyse that technique on its own.
- **Stored records:**
  - `SEQUENCE_ID = "sequence"` lives in `lib/sequence/ids.ts`, which has no server-only import and is used by both browser and server.
  - It is the `techniqueId` of every sequence record.
  - It is never a catalogue id; a test checks this.

## Review focus

1. **Bad transitions from the model:**
   - Cases: the model returns transitions that don't join neighbouring techniques (`toSkill !== fromSkill + 1`), refer past the end, or repeat.
   - Expected: normalisation keeps only valid neighbour transitions, with the first one winning per `fromSkill`.
   - Tested in Task 2.
2. **Zero techniques detected with confidence ≥ 50:**
   - Expected: outcome `refilm` with the reason "No techniques were found. Film 2–6 techniques back to back."
   - Tested in Task 2.
3. **Sequence records must not leak into per-technique features:** technique pages, stats, badges, the level recommendation, compare, gaps, the training plan, and "previous session" lookups for single or consistency.
   - Expected: `scoreOf` returns `null` for sequence records, and every one of those consumers is covered by a test with a sequence record in the data.
   - Tested in Task 6.
4. **The results page for a sequence record must not fall through to the single-rep adapter** (`useResultsData.viewOf`).
   - Tested in Task 5.
5. **Unusable timestamps:**
   - Cases: malformed, past the clip end, or `endTime` before `startTime`.
   - Expected: the marker and "Show me" are skipped for that technique; the card still shows.
   - Tested in Task 5.
6. **Mode switch after adding hints:**
   - Switching away from Sequence and back keeps the hints.
   - Hints are only sent in sequence mode.
   - In sequence mode the technique picker is hidden, and the Analyse button does not need a technique.
   - Tested in Task 4.

---

### Task 1: Sequence result schema and placeholder technique

**Files:**
- Create:
  - `lib/sequence/ids.ts`
  - `lib/engine/sequence/result.ts`
  - `tests/engine/sequence-result.test.ts`

**Interfaces — Produces:**

```ts
// lib/sequence/ids.ts (browser-safe)
export const SEQUENCE_ID = "sequence";
export const SEQUENCE_PHASES = ["approach", "execution", "followThrough", "bodyShape", "timing"] as const;
export const SEQUENCE_PHASE_LABELS: Record<(typeof SEQUENCE_PHASES)[number], string>;
// lib/engine/sequence/result.ts (server-only)
sequenceResultSchema(ids: readonly [string, ...string[]])   // techniqueId: z.enum(ids)
SequenceResultSchema   // = sequenceResultSchema(all catalogue ids)
//   skills[1..10 max, may be empty]: { techniqueId, startTime, endTime, score int 0–100, quality enum,
//                                      keyObservation, improvement, phaseScores { 5 phases, int 0–100 } }
//   transitions[]: { fromSkill int ≥1, toSkill int ≥1, quality enum, score int 0–100, observation }
//   overallScore int 0–100, sequenceRating enum, flowAnalysis, strengths string[], improvements string[],
//   coachSummary, confidenceScore int 0–100, confidenceReason
type SequenceResult = z.infer<typeof SequenceResultSchema>
type StoredSequenceResult = SequenceResult
SEQUENCE_TECHNIQUE: Technique   // placeholder for prompt ctx: id SEQUENCE_ID, name "Several techniques back to back",
                                // phases = SEQUENCE_PHASE_LABELS values; never stored, never shown
```

- [ ] **Step 1: Write failing tests** for these cases:
  - A full valid result parses.
  - An unknown `techniqueId` fails.
  - Quality `"great"` fails.
  - 11 skills fail.
  - `toResponseJsonSchema(SequenceResultSchema)` lists `skills` and `overallScore` in `required`, has the techniqueId `enum`, and has no `$ref` and no boolean `additionalProperties`.
  - `SEQUENCE_ID` is not a catalogue id.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests; they PASS.
- [ ] **Step 5:** Commit `feat(engine): add sequence result schema`.

### Task 2: Sequence prompt sections, post-processing and mode config

**Files:**
- Create:
  - `lib/engine/sequence/prompt.ts`
  - `lib/engine/sequence/postprocess.ts`
  - `tests/engine/sequence-prompt.test.ts`
  - `tests/engine/sequence-postprocess.test.ts`
- Modify:
  - `lib/engine/prompts/types.ts`: optional `sequence?: { catalogue: { id: string; name: string; category: string }[]; hints: string[] }` on `PromptCtx`.
  - `lib/engine/modes.ts`: add `SEQUENCE_MODE`.

**Interfaces — Produces:**

```ts
SEQUENCE_SECTIONS: PromptSection[]
//   1. role: elite coach watching several different techniques back to back
//   2. profile; level expectation (reuse the phase 2 builders)
//   3. slow-mo note (reuse)
//   4. hints block, only when hints are given; names them in order as "name (id)"
//   5. the task: watch the whole clip, find every technique in order, times, score, five phases,
//      transitions between neighbours (fromSkill/toSkill are 1-based skill numbers), overall flow
//   6. the catalogue as "id: name (category)" lines with "use the closest match"
//   7. overall score bands and sequence rating meaning
//   8. confidence rubric (reuse)
//   9. required fields naming every SequenceResultSchema field, with "m:ss.s" times
normalizeSequence(r: SequenceResult): SequenceResult
//   keep transitions with 1 ≤ fromSkill, toSkill === fromSkill + 1 ≤ skills.length; first one wins per fromSkill
sequencePostProcess(raw: SequenceResult, ctx: RunCtx): AnalysisOutcome<StoredSequenceResult>
//   confidence < 50 → refilm (sequence tips); skills.length === 0 → refilm with the exact reason; else ok
SEQUENCE_FILMING_TIPS: string[]
SEQUENCE_MODE: ModeConfig<SequenceResult, AnalysisOutcome<StoredSequenceResult>>
//   prechecks [slowMoCheck]; usesPros false; usesMeasurements false; needsTechnique false
```

Add `needsTechnique: boolean` to `ModeConfig` (true for single and consistency).

- [ ] **Step 1: Write failing tests** for these cases:
  - The prompt names every schema field and every catalogue id.
  - With hints, the prompt lists them in order and includes the "never score a listed technique you cannot see" rule.
  - Without hints, the prompt has no hints block.
  - The prompt never contains "undefined" or "null".
  - Normalisation drops a 1→3 transition, a 3→4 transition with only 3 skills, and a duplicate 1→2.
  - Zero skills → refilm with the exact reason.
  - Confidence 49 → refilm with the sequence tips.
  - The ok outcome has no level change: a score of 60 stays 60 at beginner.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests; they PASS.
- [ ] **Step 5:** Commit `feat(engine): add sequence mode config`.

### Task 3: runAnalysis and /api/analyze run sequence mode

**Files:**
- Modify:
  - `lib/engine/run.ts`
  - `lib/engine/modes.ts` (`ModeId`, `AnyOutcome`, `modeConfig`)
  - `app/api/analyze/route.ts`
  - `tests/engine/run.test.ts`
  - `tests/api/analyze.test.ts`

**Interfaces:**
- `AnalyzeInput`:
  - `mode` becomes `"single" | "consistency" | "sequence"`.
  - Gains `hints?: string[]`.
- `AnyOutcome` includes `AnalysisOutcome<StoredSequenceResult>`.
- When `mode.needsTechnique` is false, `runAnalysis`:
  - Does not look up `input.techniqueId`.
  - Uses `SEQUENCE_TECHNIQUE`.
  - Sets `ctx.sequence = { catalogue, hints }`, with the catalogue taken from `content`.
  - Add `listTechniques()` to `content/index.ts` (returns `contentBundle.techniques`) and a `listTechniques` dependency to `RunDeps.content`; the route, eval and `scripts/scratch` callers pass it.
- The wrong-technique agreement reads the flag defensively (`(value as { wrongTechniqueDetected?: unknown }).wrongTechniqueDetected === true`), because the sequence schema has no such flag. `RunMode` is loosened to match.
- The route:
  - Accepts `mode: "sequence"` with `techniqueId` equal to `SEQUENCE_ID`.
  - Accepts `hints` as `z.array(z.string()).max(8)`, each a known technique id.
  - Returns 400 for an unknown hint, for 9 hints, for `mode: "sequence"` with another `techniqueId`, and for `mode: "shot"`.

- [ ] **Step 1: Write failing tests** for these cases:
  - Sequence mode runs exactly one pre-check (slowMo) and one main call with the sequence schema.
  - The main prompt contains the catalogue and the hints.
  - Measurements passed in are ignored.
  - `getTechnique` is never called with `"sequence"`.
  - A main-call failure gives the same error outcome as single mode.
  - The route cases listed above.
  - Single and consistency behaviour is unchanged; the existing tests still pass.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests; they PASS.
- [ ] **Step 5:** Commit `feat(engine): run sequence mode through runAnalysis`.

### Task 4: Analyse screen sequence mode with optional hints

**Files:**
- Modify:
  - `app/analyze/AnalyzeFlow.tsx` (and its CSS)
  - `app/analyze/page.tsx` (`?mode=sequence`)
  - `lib/analyze/runClientAnalysis.ts`
  - `app/_train/TrainHub.tsx` (a secondary "Film a sequence" link to `/analyze?mode=sequence`)
  - `tests/analyze/runClientAnalysis.test.ts`
  - `tests/app/analyze.test.tsx`
  - `tests/app/train.test.tsx`

**Mode control:** the mode control gets a third option, "Sequence". Helper text: "Do 2–6 different techniques back to back in one clip."

**Sequence mode screen:**
- The technique picker is replaced by an optional "Techniques you did (optional)" ordered list.
- The list is built with a grouped technique select and an "Add" button.
- Each item has a numbered row and a "Remove" button.
- At most 8 items; "Add" is disabled at 8.
- "Analyse" only needs a file.

**`runClientAnalysis(file, techniqueId, deps, mode, hints?)` in sequence mode:**
- Skips `measureClip` and `previous`.
- Sends `techniqueId: SEQUENCE_ID` and `hints` (only when non-empty).
- Stores the record with `mode: "sequence"` and `techniqueId: SEQUENCE_ID`.
- History is listed by `SEQUENCE_ID`, which is harmless; better still, skip loading history in this mode.
- A `wrongTechnique` outcome cannot happen in this mode; leave that branch unchanged.

- [ ] **Step 1: Write failing tests** for these cases:
  - Sequence mode never calls measure and sends `mode: "sequence"`, the sentinel id and the hints in order.
  - The stored record has mode `sequence`.
  - No `previous` is sent.
  - Hints survive a mode switch away and back.
  - Hints are not sent in single mode.
  - The ninth "Add" is disabled.
  - `?mode=sequence` preselects Sequence.
  - The Train hub link goes to `/analyze?mode=sequence`.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests and the build; they PASS.
- [ ] **Step 5:** Commit `feat(analyze): add sequence mode with optional technique hints`.

### Task 5: Sequence results view

**Files:**
- Create:
  - `lib/results/sequenceView.ts`
  - `app/results/[id]/sequence/*.tsx` (and CSS)
  - `tests/results/sequenceView.test.ts`
  - `tests/app/results-sequence.test.tsx`
- Modify:
  - `app/results/[id]/useResultsData.ts`: `viewOf` branches on `"sequence"`; no pro lookup; `techniqueName` is "Sequence".
  - `ResultsView.tsx` / `ResultsBody.tsx`.

**Layout, top to bottom (same design rules as single):**
1. Video with one marker per technique at its `startTime`. The label is the technique name; the kind is `fix` for the lowest-scoring technique and `contact` otherwise.
2. ScoreDisplay with `overallScore`. The label is the sequence rating. No delta. Shows confidence.
3. One "Coach's summary" card: `coachSummary`, then `flowAnalysis`.
4. A technique list. Each card has:
   - number, emoji and name from `techniqueIndex` (fallback: the id);
   - `start – end`, score, quality, `keyObservation`, `improvement`;
   - five PhaseBars;
   - a secondary "Show me" button when the time is usable;
   - a link "Analyse this on its own" to `/analyze?technique=<id>`.
5. A "Transitions" list: "A → B", quality, score, observation. Hidden when there are none.
6. Collapsed Section "Strengths and what to improve".
7. Delete session (reuse `DeleteSession`).

**Not included:**
- No coach chat, share card or diagram on sequence results in this phase.
- Refilm and missing-video behaviour is the same as single.

- [ ] **Step 1: Write failing tests** for these cases:
  - The view maps every `SequenceResult` field.
  - Markers skip malformed, out-of-range and end-before-start times.
  - The weakest technique gets the `fix` kind.
  - Transition names resolve from skill numbers.
  - "Show me" seeks to the technique start.
  - "Analyse this on its own" links to the right technique.
  - A refilm sequence record shows the refilm card first.
  - A sequence record never renders the single-rep view; there is no pro lookup.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests and the build; they PASS.
- [ ] **Step 5:** Commit `feat(results): add sequence results view`.

### Task 6: Sequences in history, kept out of per-technique features

**Files:**
- Create: `lib/progress/sequences.ts`
- Modify:
  - `app/progress/OverviewTab.tsx` (and its props from `ProgressView.tsx`)
  - tests in `tests/progress/*`, `tests/app/progress.test.tsx`, `tests/drills/*`, `tests/app/compare.test.tsx`, `tests/app/technique.test.tsx`

**`recentSequences(records, n = 10)`:**
- Returns non-legacy sequence records with an ok or refilm outcome, newest first.
- Each entry is `{ id, createdAt, count, score, names }`.
- `score` is `overallScore` for ok records and `null` for refilm.
- `names` holds the first three technique names, followed by "+n more".

**Progress Overview "Sequences" block:**
- One row per sequence: date, "N techniques", names, score.
- Each row links to `/results/<id>`.
- Hidden when there are none.

**Exclusion tests:** with a sequence record (score 95) in the data, each of these is unchanged:
- `scoreOf`/`scored`
- `techniqueStats`
- `deriveBadges` (session counts)
- `recommendLevel`/`levelBanner`
- `eligibleChoices` (compare)
- `weakPhases`/gaps
- `weeklyPlan`
- the technique page's session list
- `previousScored` for a single record

- [ ] **Step 1: Write failing tests** for these cases:
  - The `recentSequences` mapping, order and cap.
  - The block renders and links.
  - The block is hidden when empty.
  - Every exclusion above.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement. The exclusions should already hold; fix any consumer that leaks.
- [ ] **Step 4:** Run the tests and the build; they PASS.
- [ ] **Step 5:** Commit `feat(progress): list sequence sessions`.

### Task 7: Eval scores sequence clips

**Files:**
- Modify:
  - `eval/manifest.schema.ts`
  - `scripts/eval/score.ts`
  - `scripts/eval/clip.ts`
  - `scripts/eval/report.ts` (if the row shape needs it)
  - `eval/README.md`
  - `tests/eval/*`

**Manifest:**
- `mode` adds `"sequence"`, and `case` adds `"sequence"`; each requires the other.
- `techniqueId` must be `SEQUENCE_ID`.
- `expected.techniques: string[]` is required for sequence: ordered catalogue ids.
- Optional `hints: string[]`.

**Scoring:**
- An ok run passes when `expected.techniques` is an ordered subsequence of the detected ids and the number detected is at most `expected.techniques.length + 1`.
- The clip passes when the majority status matches and most ok runs pass.
- `scoreRange`, when present, checks the median `overallScore`.

**Report:** "Techniques (expected / got)" shows the ids in order for sequence rows.

- [ ] **Step 1: Write failing tests** for these cases:
  - Expected `[a, b, c]` passes with detected `[a, x, b, c]` and fails with `[a, c, b]` or `[a, b]`.
  - A manifest with sequence mode but no `expected.techniques` is rejected.
  - The report row shows both lists.
- [ ] **Step 2:** Run the tests; they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests; they PASS.
- [ ] **Step 5:** Commit `feat(eval): score sequence clips by detected techniques`.

---

## Manual steps (Konrad)

- **Film 2–3 sequence clips** (for example: inside-foot curl → step-over → ground pass, 10–25 s, side-on). Add them under `eval/clips/seq-*` with manifests, then run `npm run eval -- --only seq-...`.
- **Phone check of the sequence screens**, together with the pending phone test.

## Not in this plan

- Shot analyser (phase 5b).
- Coach chat, share card and pro-style matching for sequence results.
- Sequence score trends over time.
