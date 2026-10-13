# FootyCoach rewrite — phase 3 (consistency mode) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player films several reps of one technique in one clip and gets each rep scored, a consistency score, and a diagnosis of what varies — through the same engine, routes, store and results screen as single-rep.

**Architecture:** Consistency is a second `ModeConfig` (spec: "each mode is a small configuration, not its own code path"). `runAnalysis` picks the mode config from `input.mode`; the consistency config has its own schema, prompt sections and post-processing, runs the slow-motion and wrong-technique pre-checks but no pro scoring, and ignores pose measurements. The browser gets a mode switch on the analyse screen and a consistency results view; the eval scores consistency clips by rep count.

**Tech stack:** as phase 2 (Next 16.1, React 19, TS strict, Zod 4, idb, Vitest).

**Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` (Analysis engine; Build order item 3). Old consistency prompt and results: `old/app/page.tsx` lines ~2795-2828 (prompt, JSON shape) and ~337-456 (`ConsistencyResults`). Phase 2 plan and ledger: `docs/superpowers/plans/2026-10-08-phase2-engine-single-rep.md`, `.superpowers/sdd/2026-10-08-phase2-engine-single-rep/progress.md` (rulings A–I still hold).

## Global constraints

- All phase 1 and phase 2 global constraints hold (CLAUDE.md; phase 2 plan "Global constraints").
- Consistency clips: same size/length limits as single (200 MB, 60 s).
- Consistency score bands (old prompt, verbatim meaning): 85+ nearly identical reps; 65–84 same shape, minor variance; 45–64 visible variance in key mechanics; below 45 every rep different. Ratings: "very consistent" | "fairly consistent" | "inconsistent" | "erratic".
- Rep quality: "clean" | "decent" | "rough" | "poor". Rep times "m:ss.s" like phase 2.
- Level boost is NOT applied to rep scores or the consistency score (they are judged on one standard). The session score used for history and deltas is `min(100, round(mean(rep scores)) + level boost)` (old-app parity).
- Confidence gate applies (< 50 → refilm), as for single.
- A pre-check wrong-technique flag only rejects when the main analysis agrees (phase 2 change, spec step 2).
- No pose measurement and no pro scoring in consistency mode.

## Review focus

1. **The model returns `bestRep`/`worstRep` numbers that aren't in `reps`, or `repsDetected` ≠ `reps.length`:** post-processing normalises (`repsDetected = reps.length`; best/worst recomputed from scores when invalid). Test in Task 2.
2. **Zero reps detected with confidence ≥ 50:** outcome `refilm` with reason "No complete reps were found. Film at least two reps." Test in Task 2.
3. **A consistency record and a single record for the same technique in history:** deltas compare like with like (consistency vs consistency session score; single vs single overallScore). Test in Task 5.
4. **Rep timestamps malformed or past the clip end:** those rep markers and "Show me" buttons are skipped. Test in Task 5.
5. **User switches mode after choosing a file:** the request carries the mode shown on screen; measurement is skipped in consistency mode. Test in Task 4.

---

### Task 1: Consistency result schema and generic outcome

**Files:** Create `lib/engine/consistency/result.ts`, `tests/engine/consistency-result.test.ts`; modify `lib/engine/result.ts` (generic outcome).

**Interfaces — Produces:**

```ts
// lib/engine/consistency/result.ts
ConsistencyResultSchema   // from the old JSON shape with renames:
//   wrongSkillDetected/Reason → wrongTechniqueDetected/Reason
//   reps[i]: { repNumber int ≥1, startTime "m:ss.s", endTime "m:ss.s", score int 0–100, quality enum, keyObservation }
//   repsDetected int ≥ 0, consistencyScore int 0–100, consistencyRating enum, bestRep int, worstRep int,
//   whatVaries string[], whatStaysSolid string[], varianceAnalysis, coachVerdict,
//   focusDrill { name, description, reps }, nextStep, confidenceScore int 0–100, confidenceReason
type ConsistencyResult = z.infer<typeof ConsistencyResultSchema>
type StoredConsistencyResult = ConsistencyResult & { sessionScore: number }
// lib/engine/result.ts
type AnalysisOutcome<R = StoredResult> =
  | { status: "ok"; result: R } | { status: "refilm"; reason: string; filmingTips: string[]; result: R }
  | { status: "wrongTechnique"; detected: string; reason: string; confidence: number } | { status: "error"; message: string }
```

Existing single-rep code keeps compiling with the default type parameter.

- [ ] **Step 1: Failing tests:** a full valid result parses; quality `"great"` fails; `toResponseJsonSchema(ConsistencyResultSchema)` lists `reps`, `consistencyScore` in `required` and has no `$ref`/boolean `additionalProperties`; `AnalysisOutcome<StoredConsistencyResult>` type-checks (expectTypeOf).
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(engine): add consistency result schema`.

### Task 2: Consistency prompt sections and mode config

**Files:** Create `lib/engine/consistency/prompt.ts`, `lib/engine/consistency/postprocess.ts`, `tests/engine/consistency-prompt.test.ts`, `tests/engine/consistency-postprocess.test.ts`; modify `lib/engine/modes.ts` (add `CONSISTENCY_MODE`).

**Interfaces — Produces:**

```ts
CONSISTENCY_SECTIONS: PromptSection[]   // role/task (multiple back-to-back reps), profile, previous session, level + expectation,
                                        // slow-mo note, the four-step job from the old prompt, consistency bands, confidence rubric,
                                        // required fields naming every ConsistencyResultSchema field with "m:ss.s" times
normalizeConsistency(r: ConsistencyResult): ConsistencyResult   // repsDetected = reps.length; invalid best/worst → argmax/argmin score (ties: lower repNumber)
consistencyPostProcess(raw: ConsistencyResult, ctx: { techniqueId: string; level: string }): AnalysisOutcome<StoredConsistencyResult>
//   wrongTechniqueDetected → wrongTechnique (detected "", confidence 100); confidence < 50 → refilm (filming tips as single);
//   reps.length === 0 → refilm "No complete reps were found. Film at least two reps."; else ok with sessionScore
CONSISTENCY_MODE: ModeConfig<ConsistencyResult>   // prechecks: slowMo + wrongTechnique only
```

Reuse phase 2 section builders where they fit (profile, previous, level, slow-mo, confidence rubric) instead of copying them.

- [ ] **Step 1: Failing tests:** prompt names every schema field, says reps are judged on one standard, includes the four consistency bands and the confidence rubric, never contains "undefined"/"null"; `normalizeConsistency` fixes repsDetected and an out-of-range bestRep; sessionScore for reps 60/70/80 at beginner is 85, at elite 70, capped at 100; zero reps → refilm with the exact reason; confidence 49 → refilm.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(engine): add consistency mode config`.

### Task 3: runAnalysis selects the mode

**Files:** Modify `lib/engine/run.ts`, `lib/engine/modes.ts` (export `modeConfig(mode)`), `app/api/analyze/route.ts` (accept `mode: "consistency"`), `tests/engine/run.test.ts`, `tests/api/analyze.test.ts`.

**Interfaces:** `AnalyzeInput.mode: "single" | "consistency"`; `runAnalysis` returns `AnalysisOutcome<StoredResult | StoredConsistencyResult>`. Mode-specific behaviour stays in the mode config: which pre-checks run, whether pro scoring and measurements apply (single only), sections, schema, post-processing. The space-awareness drop and pro/measurement attachment stay single-only.

- [ ] **Step 1: Failing tests:** consistency runs exactly the slowMo and wrongTechnique pre-checks (no proScores call) then one main call with the consistency schema; measurements passed in are ignored (not in prompt, not on result); wrong technique needs main agreement as in single; `/api/analyze` accepts `mode: "consistency"` and rejects `mode: "sequence"` with 400.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(engine): run consistency mode through runAnalysis`.

### Task 4: Analyse screen mode switch

**Files:** Modify `app/analyze/AnalyzeFlow.tsx` (+ css), `lib/analyze/runClientAnalysis.ts`, tests in `tests/analyze/` and `tests/app/analyze.test.tsx`.

A two-option segmented control above the file inputs: "One rep" (default) / "Several reps" (`?mode=consistency` preselects). Helper text under "Several reps": "Film 3–6 reps of the same technique in one clip." `runClientAnalysis(file, techniqueId, deps, mode)` skips `measureClip` in consistency mode, sends `mode`, stores the record with `mode: "consistency"`, and `previous` uses only records of the same mode (score = `sessionScore` for consistency).

- [ ] **Step 1: Failing tests:** consistency mode never calls measure and sends `mode: "consistency"`; the stored record has `mode: "consistency"`; previous is taken from the latest consistency record, ignoring a newer single record; switching the control after picking a file sends the visible mode; `?mode=consistency` preselects "Several reps".
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(analyze): add one rep / several reps switch`.

### Task 5: Consistency results view

**Files:** Create `lib/results/consistencyView.ts`, `app/results/[id]/consistency/*.tsx` (+ css), tests `tests/results/consistencyView.test.ts`, `tests/app/results-consistency.test.tsx`; modify `app/results/[id]/ResultsView.tsx` / `useResultsData.ts` to branch on `record.mode`.

Top to bottom (same design rules as single): video with one marker per rep at its `startTime` (label "Rep n", kind `fix` for the worst rep, `contact` otherwise); ScoreDisplay with `consistencyScore`, label = rating, delta vs previous consistency session (consistencyScore), confidence; one "Coach's verdict" card (`coachVerdict`, then `varianceAnalysis`); a rep list (rep number, score, quality, key observation, "Best"/"Weakest" tags, secondary "Show me" when the start time parses and is in range); collapsed Sections: "What varies and what stays solid", "Drill and next step". Refilm and missing-video behaviour as single.

- [ ] **Step 1: Failing tests:** view maps every ConsistencyResult field; markers skip bad/out-of-range times; delta compares to the previous consistency record only; best/worst tags on the right reps; "Show me" seeks to the rep start; refilm consistency record shows the refilm card first.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(results): add consistency results view`.

### Task 6: Eval scores consistency clips

**Files:** Modify `scripts/eval/score.ts`, `scripts/eval/clip.ts`, `scripts/eval/run.ts`, `eval/README.md`, `tests/eval/*`.

Consistency clips are no longer skipped: they run with `mode: "consistency"`; pass when the majority status matches and the median `repsDetected` (over ok runs) equals `expected.reps`; `scoreRange`, when present, checks the median `sessionScore`. Report shows "Reps (expected / got)" for consistency rows.

- [ ] **Step 1: Failing tests:** a consistency clip with expected reps 4 passes with runs detecting 4/4/3 and fails with 3/3/4; skip logic removed; report row shows "4 / 4".
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(eval): score consistency clips by rep count`.

---

## Not in this plan

Sequence mode and shot analyser (phase 5); history/progress screens and coaching chat (phase 4).
