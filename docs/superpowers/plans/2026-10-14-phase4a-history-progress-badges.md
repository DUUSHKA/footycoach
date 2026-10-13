# FootyCoach rewrite — phase 4a (history, progress, badges) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app becomes navigable day to day: a Train hub to pick a technique, a technique page with its session history (each session replays its stored video), a Progress area (scores, category radar, level recommendation, badges, gaps, compare two sessions side by side), and badges that are actually earned from new analyses.

**Architecture:** Pure progress logic in `lib/progress/` (one scoring rule for single, consistency and legacy records), read through the existing Store hooks. Screens are App Router pages built from `components/ui`. A bottom nav in the root layout links Train, Progress and Profile. Badges are derived from history and persisted with `earnedAt` when first earned.

**Tech stack:** as phases 1–3.

**Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` (Storage; Design system: "one primary action per screen"; Build order item 4). Old-app behaviour, numbers and bugs: `.superpowers/sdd/phase4-old-features-facts.md` (sections 1, 5, 7, 8). Phase 4b (coaching chat, technique diagram, drills and training plan, share cards) is a separate plan.

## Global constraints

- All earlier global constraints hold (CLAUDE.md; phases 2–3).
- One score rule everywhere (`scoreOf`): single → `result.result.overallScore`; consistency → `result.result.sessionScore`; legacy → `result.score`; refilm with no usable score, wrongTechnique and error → no score. Consistency records with no reps are never counted (`isComparableConsistency`).
- Skill tiers by best score: Bronze 1–59, Silver 60–74, Gold 75–89, Elite 90–100; none at 0.
- Meta badges (old rules, fixed descriptions): finisher ≥3 shooting techniques best ≥75; magician ≥3 dribbling ≥75; metronome ≥2 passing ≥75; silk ≥2 first_touch ≥75; elite ≥3 any ≥90; complete ≥10 any ≥60 ("Silver on 10 or more techniques"); dedicated ≥20 scored sessions; sniper any shooting ≥90; dribbler `elastico` and `roulette` both ≥75; creator every passing technique ≥75 ("Gold on every passing technique").
- Level recommendation (old thresholds, true recency): take each technique's last 3 scored sessions, merge, keep the newest 15 by `createdAt`; needs ≥5 scores. Up: avg ≥75 and ≥60% of scores ≥78, not at elite. Down: avg <45 and ≥60% of scores <45, not at beginner.
- Per-technique level from the mean of its last 5 scores: ≥85 elite, ≥75 professional, ≥65 semi_pro, ≥55 advanced, ≥45 intermediate, else beginner.
- Dates shown with day, month and year ("13 Oct 2026"); "Today" / "Yesterday" for recent ones.
- Deleting a session needs an in-page confirm (no `window.confirm`) and removes its video unless another analysis references it.

## Review focus

1. **History mixes legacy, single and consistency records for one technique:** best, trend and badges use `scoreOf`; trend compares like modes only. Test in Task 1.
2. **A badge rule stops holding after a session is deleted:** already-earned badges stay earned (persisted `earnedAt`); the derived list only adds. Test in Task 2.
3. **Deleting the newest session of a technique:** best, latest and trend recompute; the results page for the deleted id shows "This analysis doesn't exist." Test in Task 3.
4. **Fewer than 5 scores, or a dismissed recommendation:** no level banner; dismissal hides that recommendation until the next scored session. Test in Task 4.
5. **Compare with one clip evicted:** the other clip still plays; the missing side says "This clip is no longer stored." Test in Task 7.

---

### Task 1: Progress logic

**Files:** Create `lib/progress/score.ts`, `lib/progress/stats.ts`, `lib/progress/level.ts`, `tests/progress/*.test.ts`.

**Interfaces — Produces:**

```ts
scoreOf(r: AnalysisRecord): number | null
scored(records: AnalysisRecord[]): { record: AnalysisRecord; score: number }[]   // newest first, unscorable dropped
interface TechniqueStats { techniqueId: string; best: number; latest: number; avg: number; count: number; trend: number | null /* latest − previous of the same mode */; lastAt: string }
techniqueStats(records: AnalysisRecord[]): Map<string, TechniqueStats>
categoryScores(stats: Map<string, TechniqueStats>, index: TechniqueSummary[]): Record<CategoryId, { avg: number; best: number; trained: number; total: number }>
skillTier(best: number): "bronze" | "silver" | "gold" | "elite" | null
recentScores(records: AnalysisRecord[]): number[]                  // rule in Global constraints
recommendLevel(records: AnalysisRecord[], current: Level): { direction: "up" | "down"; to: Level; avg: number; n: number } | null
levelProgress(records: AnalysisRecord[]): { avgProgress: number; pctProgress: number; overall: number } | null   // old Level-tab formulas, ≥3 scores
techniqueLevel(records: AnalysisRecord[], techniqueId: string): Level | null   // needs ≥2 scores
weakest(stats, index, n = 3); untrained(stats, index, n = 3); weakPhases(records, n = 4)  // old WeaknessDetector rules (phase avg < 70, single records only)
```

- [ ] **Step 1: Failing tests:** scoreOf for each record kind incl. legacy and repless consistency (null); trend skips a consistency record between two single ones; categoryScores averages bests of trained techniques only; tier boundaries 59/60/74/75/89/90; recentScores uses createdAt not object order; recommendLevel up at avg 76 with 60% ≥78, null with 4 scores, never above elite; techniqueLevel boundaries; weakPhases ignores consistency records.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement (pure). **Step 4:** Run. PASS. Commit `feat(progress): add scoring, stats and level logic`.

### Task 2: Badges earned from new analyses

**Files:** Modify `lib/store/badges.ts` (deriveBadges uses `scoreOf`/stats; descriptions), `lib/analyze/runClientAnalysis.ts` (award after save), `lib/store/store.ts` if needed; create `lib/progress/badges.ts` (catalogue: id, name, description, emoji-free label); tests.

**Interfaces — Produces:** `BADGES: { id; name; description }[]` (10, rules in Global constraints); `deriveBadges(records: AnalysisRecord[]): string[]` (now counts new-format records); `awardNewBadges(store): Promise<string[]>` (awards derived ids not yet stored, returns the newly awarded ids). `runClientAnalysis` returns `{ ok: true, analysisId, newBadges: string[] }`; the results URL carries `?badges=<ids>` so the results screen shows a quiet "New badge: <name>" line under the score.

- [ ] **Step 1: Failing tests:** three new-format shooting analyses at 76 award "finisher"; a second save awards nothing new; deleting the sessions leaves "finisher" stored; legacy import still awards as before; results screen shows "New badge: Clinical finisher" for `?badges=finisher`.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(badges): earn badges from new analyses`.

### Task 3: Delete a session

**Files:** Modify `lib/store/store.ts` (`analyses.remove(id): Promise<void>` — deletes the record and its video unless another record references the same `videoId`), `lib/store/hooks.ts` (useHistory refresh), `app/results/[id]/*` (a secondary "Delete this session" button with an in-page confirm "Delete this session? This can't be undone." → Delete / Cancel; after delete → `/technique/<id>`); tests.

- [ ] **Step 1: Failing tests:** remove deletes the record and its video; a shared videoId is kept; results page delete flow asks first, deletes on confirm, navigates; cancel keeps it.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(store): delete a session and its clip`.

### Task 4: Navigation and Train hub

**Files:** Create `components/ui/BottomNav.tsx` (+ css), `app/(train)/…` or modify `app/page.tsx` → Train hub; modify `app/layout.tsx`; profile gains optional `levelHistory?: { level; at; note }[]` and `levelRecDismissedAt?: string` (schema + store + backup schema; old backups still import); tests.

Bottom nav (fixed, safe-area aware): Train `/`, Progress `/progress`, Profile `/profile`; current item marked with `aria-current="page"`. Train hub: header "<name or Player> · <level> · <n> sessions"; level banner when `recommendLevel` returns a value and it isn't dismissed since the last scored session (primary "Move to <level>", secondary "Stay at <level>" — move writes profile.level + levelHistory entry; stay writes levelRecDismissedAt); category tabs (8, sentence case labels); technique list for the active category: name, difficulty, best score and tier label when trained; each item links to `/technique/<id>`. One primary action: the banner's button when shown, else none (navigation links are not primary buttons).

- [ ] **Step 1: Failing tests:** nav marks the current route; hub lists a category's techniques with tier for trained ones; banner shows for an up recommendation, "Stay" hides it until a newer scored session, "Move" updates profile and levelHistory; old backup without the new profile fields imports.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(app): add bottom nav and train hub`.

### Task 5: Technique page with session history

**Files:** Create `app/technique/[id]/page.tsx` + client view + css; tests.

Top to bottom: name, alias, difficulty; best score with tier and trend; one primary "Analyse a clip" → `/analyze?technique=<id>`; filming tips (Section, collapsed); session list newest first grouped by date ("Today", "Yesterday", "13 Oct 2026"): mode ("One rep" / "Several reps" / "Imported"), score, refilm shown as "Refilm", each row links to `/results/<id>`; empty state "No sessions yet. Analyse your first clip." Unknown id → "This technique doesn't exist."

- [ ] **Step 1: Failing tests:** list order and grouping; mode labels; refilm row; empty state; unknown id; primary link carries the technique.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(app): add technique page with session history`.

### Task 6: Progress screen

**Files:** Create `app/progress/page.tsx` + views (`ScoresTab`, `OverviewTab` with an SVG radar, `LevelTab`, `BadgesTab`, `GapsTab`) + css; tests.

Tabs (accessible tablist): Scores (per trained technique: best, latest, average, trend, count; link to technique page), Overview (radar of 8 categories from `categoryScores` — inline SVG, colours from tokens via `currentColor`/CSS classes, no hex; per-category trained x/y and average), Level (levelProgress bars, technique levels above/below the profile level, level history), Badges (10 badges, earned with date, unearned dimmed; tier per trained technique), Gaps (weakest 3 with up to 2 library drills each, weak phases, untrained 3). A "Compare two sessions" link to `/compare`. Empty state when no scored sessions.

- [ ] **Step 1: Failing tests:** each tab renders its data from fixture records; radar has 8 axes and handles all-zero; earned badges show their date; empty state.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests, build (check-styles). PASS. Commit `feat(progress): add progress screen`.

### Task 7: Compare two sessions

**Files:** Create `app/compare/page.tsx` + view + css; tests.

Pick a technique (only techniques with ≥2 scored sessions of the same mode), then session A and B (default: previous and latest). Shows both videos side by side (stacked on narrow screens) when stored, each with its own player; score delta (B − A, signed); for single sessions, phase scores side by side with per-phase delta; strengths and next steps side by side. `?technique=` and `?a=&b=` preselect. Evicted clip → "This clip is no longer stored." on that side.

- [ ] **Step 1: Failing tests:** eligible technique list; default A/B; delta sign; phase deltas for single; consistency sessions compare session score only; evicted clip message on one side only.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS. Commit `feat(progress): compare two sessions side by side`.

---

## Not in this plan (phase 4b)

Coaching chat (provider-switchable, Claude by default), technique diagram, drill library with completion and the weekly training plan, share cards.
