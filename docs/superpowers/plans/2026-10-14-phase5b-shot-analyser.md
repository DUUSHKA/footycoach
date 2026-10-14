# FootyCoach rewrite — phase 5b (shot analyser) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player films one shot at an empty goal and picks a mode (open play, penalty, free kick) and, optionally, the distance. They get back:

- where the shot went: a 3×3 zone, or a miss;
- its speed: measured when the distance is known, otherwise estimated;
- its flight: trajectory and curl;
- a technique breakdown and tips;
- the chance of scoring against six goalkeeper levels.

The keeper verdicts come from a fixed formula in our code, so the same shot always gets the same verdicts and the player can see why.

**Architecture:**

The shot analyser is a fourth `ModeConfig` (`needsTechnique: false`, sentinel `SHOT_ID = "shot"`). It runs the slow-motion pre-check and one main call. The model reports what it can see:

- the moment of contact and the moment the ball reaches the goal line, as clip times;
- the zone;
- shot type, trajectory, curl and power;
- a technique breakdown;
- mode extras.

**Speed** is computed in code as `distance ÷ (flight time ÷ slow-motion factor)` when the player gave a distance. Otherwise it is estimated from the model's power rating and labelled "estimated".

**Keeper verdicts:** a pure, browser-safe `lib/shot/keeper.ts` turns zone + speed + distance + mode into a goal chance and a verdict for each keeper level.

**Results:** the player can correct the zone (tap the grid) and the contact and arrival times ("Set contact here" / "Set arrival here" on the paused video). The verdicts then recompute instantly in the browser, and the corrections are saved on the record.

**Ball tracking (old app's CV) is not ported.** The old tracker:

- read 18 frames at 640×360;
- treated any white pixel blob as the ball;
- had no depth;
- and its own prompt told the model to ignore the speed it produced.

Instead, Task 8 is a measured spike of two real trackers on Konrad's clips:

- **Free, in the browser:** MediaPipe Object Detector, the COCO "sports ball" class, using the `@mediapipe/tasks-vision` we already load.
- **Hosted:** SAM 3 video tracking with the text prompt "soccer ball" on fal.ai, about $0.005 per 16 frames.

Either one could find the contact and arrival frames automatically and draw the ball's path. A later phase integrates the winner only if the spike shows it beats manual marks.

**Tech stack:** as before (Next 16.1, React 19, TS strict, Zod 4, idb, Vitest).

**References:**
- **Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` (Build order item 5).
- **Old-app facts:** `.superpowers/sdd/phase5-old-features-facts.md` section B and section D (judgement). Read it instead of `old/` unless a detail is missing.
- **Patterns to copy:** phase 5a sequence mode (`lib/engine/sequence/*`, `lib/results/sequenceView.ts`, `app/results/[id]/sequence/*`, `lib/progress/sequences.ts`, `app/progress/SequencesBlock.tsx`). It is the closest pattern: a mode with no single technique, sentinel id, own results view, own Progress block.

## Global constraints

- **Earlier rules still apply:** all phase 1–5a global constraints and rulings hold. In particular:
  - Prompts stay on the server.
  - CSS uses tokens only.
  - Practise TDD.
  - `npm test` and `npm run build` pass before every commit.
  - No large enums are sent in `responseJsonSchema`. Gemini rejected about 100 values with a 400 error. Small enums (≤ 12 values) are fine.
- **Clip limits:** same as single: 200 MB and 60 s.
- **Modes:**

  | id | Label | Helper text |
  | --- | --- | --- |
  | `"openplay"` | "Open play" | "A shot from open play: first-time, volley, or after a dribble." |
  | `"penalty"` | "Penalty" | "From the spot, 12 yards." |
  | `"freekick"` | "Free kick" | "A dead-ball shot, with or without a wall." |

- **Distance:**
  - Optional chips for 6, 12, 18, 25 and 30 yards, plus "Other" (a number from 3 to 50 yards).
  - Labels show yards and metres ("18 yd · 16 m"). The value is stored in metres (`yards × 0.9144`, rounded to 0.1).
  - Penalty mode preselects 12 yards.
- **Filming tips, all modes** (changed after final review: side-on hides left/right):
  - "Film from behind the shooter, slightly to one side, with the whole goal in frame."
  - "Keep the camera still; a tripod or a friend helps."
  - "Slow motion makes the speed much more accurate."
  - "Make sure the ball can be seen from the kick until it reaches the goal."
- **Filming tips by mode:**
  - **Penalty:** "Stand 2–3 m behind the penalty spot, slightly to one side."
  - **Free kick:** "Include the wall if you use one."
- **Empty goal:** the analysis always assumes an empty goal. Keepers are simulated, never read from the video.
- **Zones:**
  - Nine on-target zones: `"TL" | "TC" | "TR" | "ML" | "MC" | "MR" | "BL" | "BC" | "BR"`, as seen on screen from the shooter's side.
  - Three misses: `"miss_high" | "miss_left" | "miss_right"`.
- **Keeper levels:**

  | id | Label | Reaction (ms) | Dive reach (m) | Dive speed (m/s) |
  | --- | --- | --- | --- | --- |
  | `sunday` | "Sunday league" | 600 | 1.6 | 3.0 |
  | `amateur` | "Amateur" | 500 | 2.0 | 3.6 |
  | `semipro` | "Semi-pro" | 430 | 2.3 | 4.2 |
  | `professional` | "Professional" | 380 | 2.5 | 4.8 |
  | `worldclass` | "World class" | 320 | 2.7 | 5.3 |
  | `elite` | "Elite keeper" | 290 | 3.0 | 5.6 |

  No real player names; the old app had "courtois".
- **Speed:**
  - **Measured** only when all three hold: a distance was given, both times parse, and `0.15 s ≤ flight ≤ 3 s` after the slow-motion correction.
  - **Estimated** otherwise, from power: `mph = 25 + power × 6.5`.
  - Shown in mph and km/h.
  - A measured speed above 90 mph is capped at 90 and flagged with "Check the contact and arrival times."
- **Confidence gate:**
  - Below 50 → refilm, with the shot filming tips.
  - Model `ballVisible: false` → refilm with "The ball couldn't be followed to the goal. Film again with the whole goal in frame."
- **Scores in history:**
  - `shotQuality` (0–100, from the model) is shown but never feeds per-technique stats.
  - `scoreOf` stays `null` for shot records, as for sequence records.

## The keeper formula (Task 2 implements exactly this)

**Inputs:**

- `zone`
- `speedMps`
- `distanceM` (default 16.5 m when unknown)
- `mode`

**Formula:**

1. **On-target check.** If the zone is a miss, every level gets goal chance 0 and the verdict `"miss"`.
2. **Flight time.** `flight = distanceM / speedMps` (seconds).
3. **Reach needed** (metres from the keeper's starting point, the centre of the goal at 1.2 m height):

   | Zone | Reach needed (m) |
   | --- | --- |
   | `TL`, `TR` | 3.4 |
   | `ML`, `MR` | 2.9 |
   | `BL`, `BR` | 3.1 |
   | `TC` | 1.4 |
   | `MC` | 0.3 |
   | `BC` | 1.3 |

4. **Mode adjustment.** In penalty mode, keepers guess: multiply `reactionMs` by 0.6 for every level.
5. **Time needed.** `needed = reactionMs/1000 + max(0, reachM − 0.8) / diveSpeed`. The 0.8 m is the reach a keeper has without diving.
6. **Margin.** `margin = flight − needed` (seconds). A positive margin means the keeper gets there.
7. **Out of reach.** If `reachM > diveReach + 0.8`, the keeper cannot get there at any speed: goal chance 97.
8. **Otherwise:** `goal chance = round(100 / (1 + exp(margin / 0.08)))`, clamped to 3–97.
9. **Verdict:**

   | Goal chance | Verdict |
   | --- | --- |
   | ≥ 80 | `"goal"` |
   | 60–79 | `"likely_goal"` |
   | 40–59 | `"close"` |
   | 20–39 | `"likely_save"` |
   | < 20 | `"save"` |

All constants live in `lib/shot/keeperConfig.ts` with a one-line source or assumption comment each. Konrad tunes them later; the tests pin the formula, not the numbers' realism.

## Review focus

1. **The keeper formula is deterministic and pure, and runs in the browser.**
   - The same input always gives the same output.
   - A miss always gives 0 and `"miss"`.
   - A higher keeper level never gives a higher goal chance for the same shot.
   - A faster shot never gives a lower goal chance.
   - Tested in Task 2 with property-style loops.
2. **The speed rule.**
   - Speed is measured only under the stated conditions, otherwise estimated.
   - Slow-motion correction is applied.
   - The cap is applied with its flag.
   - Tested in Task 2.
3. **Corrections in the browser.**
   - Correcting the zone or the times recomputes speed and verdicts with the same functions the first render used.
   - The corrections persist across a reload.
   - The model's original values are kept alongside, so "Reset" restores them.
   - Tested in Task 6.
4. **Shot records stay out of per-technique features,** as sequence records do. Tested in Task 7.
5. **The mode and distance on screen are what the request sends,** including after a mode switch. Penalty preselects 12 yd only when the player has not picked a distance. Tested in Task 5.

---

### Task 1: Shot result schema

**Files:**
- Create:
  - `lib/shot/ids.ts` (browser-safe)
  - `lib/engine/shot/result.ts`
  - `tests/engine/shot-result.test.ts`

**Interfaces — Produces:**

```ts
// lib/shot/ids.ts
export const SHOT_ID = "shot";
export const SHOT_MODES = ["openplay", "penalty", "freekick"] as const; export type ShotMode = (typeof SHOT_MODES)[number];
export const ZONES = ["TL","TC","TR","ML","MC","MR","BL","BC","BR"] as const;
export const MISSES = ["miss_high","miss_left","miss_right"] as const; export type Zone = (typeof ZONES)[number] | (typeof MISSES)[number];
// lib/engine/shot/result.ts (server-only)
ShotResultSchema:
//   ballVisible bool, contactTime "m:ss.s", arrivalTime "m:ss.s", zone enum(Zone), zoneEvidence enum("net_movement","ball_in_net","flight_path","missed"),
//   shotType enum("first_time","volley","set_up","after_dribble","penalty","free_kick"), power int 1–10,
//   trajectory enum("flat","dipping","rising","curling_left","curling_right","knuckle"), curl enum("none","slight","moderate","heavy"),
//   technique { approach, plantFoot, contact, followThrough, bodyShape } (one sentence each),
//   shotQuality int 0–100, summary, tips string[] (max 3), toNextLevel,
//   penalty?: { style enum("placed","powered","panenka","driven_low","stutter"), composure int 0–100, note },
//   freeKick?: { wallClearance enum("none","cleared","hit_wall","no_wall"), dip enum("none","slight","significant"), note },
//   confidenceScore int 0–100, confidenceReason
type ShotResult; type StoredShotResult = ShotResult & { mode: ShotMode; distanceM: number | null; slowMoFactor: number | null;
  corrections?: { zone?: Zone; contactTime?: string; arrivalTime?: string } }
```

- [ ] **Step 1: Write failing tests.**
  - A full valid result parses.
  - The zone `"middle"` fails.
  - Power 11 fails.
  - More than 3 tips fails.
  - `toResponseJsonSchema` output has no `$ref`, and every enum in it has ≤ 12 values.
  - `SHOT_ID` is not a catalogue id.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. They PASS.
- [ ] **Step 5:** Commit `feat(engine): add shot result schema`.

### Task 2: Keeper formula and speed (browser-safe, pure)

**Files:**
- Create:
  - `lib/shot/keeperConfig.ts`
  - `lib/shot/keeper.ts`
  - `lib/shot/speed.ts`
  - `tests/shot/keeper.test.ts`
  - `tests/shot/speed.test.ts`

**Interfaces — Produces:**

```ts
KEEPER_LEVELS: { id; label; reactionMs; diveReachM; diveSpeedMps }[]   // the table above, in order
type Verdict = "goal" | "likely_goal" | "close" | "likely_save" | "save" | "miss"
keeperOutcomes(shot: { zone: Zone; speedMps: number; distanceM: number | null; mode: ShotMode }):
  { levelId: string; label: string; goalChance: number; verdict: Verdict }[]
shotSpeed(input: { distanceM: number | null; contactTime: string; arrivalTime: string; slowMoFactor: number | null; power: number }):
  { mps: number; mph: number; kph: number; source: "measured" | "estimated"; capped: boolean }
```

- [ ] **Step 1: Write failing tests.**
  - Worked examples for each formula step: a TL shot at 25 m/s from 16.5 m against each level, with hand-computed values written into the test.
  - A miss gives 0 and `"miss"` for every level.
  - Monotonic in keeper level and in speed, checked over loops of zones × speeds.
  - Penalty reaction scaling.
  - The out-of-reach rule.
  - Clamping to 3–97.
  - Speed is measured when all conditions hold.
  - Speed is estimated when the distance is missing, a time doesn't parse, or the flight is outside 0.15–3 s.
  - The slow-motion factor of 4 divides the flight time.
  - The 90 mph cap and its flag.
  - mph and km/h conversions.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. They PASS.
- [ ] **Step 5:** Commit `feat(shot): add keeper formula and shot speed`.

### Task 3: Shot prompt, post-processing and mode config

**Files:**
- Create:
  - `lib/engine/shot/prompt.ts`
  - `lib/engine/shot/postprocess.ts`
  - `tests/engine/shot-prompt.test.ts`
  - `tests/engine/shot-postprocess.test.ts`
- Modify:
  - `lib/engine/prompts/types.ts` (optional `shot?: { mode: ShotMode; distanceM: number | null }`)
  - `lib/engine/modes.ts` (`SHOT_MODE`)

**Prompt sections, in this order:**
1. Role: expert shooting coach watching one shot at an empty goal.
2. Profile and level expectation (reuse).
3. Slow-motion note (reuse).
4. Mode block. Penalty: run-up, stutter, composure. Free kick: wall, dip. Open play: first-time or set-up, how telegraphed the shot is.
5. Distance block, only when given: "The player says the shot was taken from about N m. Do not estimate the distance."
6. Timing task:
   - `contactTime` is the frame the foot meets the ball.
   - `arrivalTime` is the frame the ball crosses the goal line or passes the goal.
   - Both are clip times in "m:ss.s", as precise as the video allows.
7. Zone task, net first: (1) net movement, (2) ball in the net, (3) flight path fallback.
   - Zones are as seen on screen.
   - Use a miss zone when the ball misses.
   - Use `ballVisible: false` when the ball can't be followed.
8. Power scale 1–10, with anchors.
9. Quality bands for `shotQuality`.
10. Confidence rubric (reuse).
11. Required fields.

No keeper simulation and no probabilities in the prompt.

**Interfaces — Produces:**

```ts
shotPostProcess(raw, ctx): AnalysisOutcome<StoredShotResult>
//   confidence < 50 → refilm (shot tips); ballVisible false → refilm with the exact reason; else ok
```

`mode`, `distanceM` and `slowMoFactor` are attached by the mode's `attach` hook from the run input and signals.

`SHOT_MODE`:
- prechecks: `[slowMoCheck]`
- `needsTechnique: false`
- no pros
- no measurements

- [ ] **Step 1: Write failing tests.**
  - The prompt names every schema field.
  - The distance block appears only with a distance.
  - Each mode block appears only for its mode.
  - The prompt has no "probability" and no keeper wording.
  - The prompt never contains "undefined" or "null".
  - Both refilm cases.
  - The ok outcome carries `mode`, `distanceM` and `slowMoFactor`.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. They PASS.
- [ ] **Step 5:** Commit `feat(engine): add shot mode config`.

### Task 4: runAnalysis and /api/analyze run shot mode

**Files:**
- Modify:
  - `lib/engine/run.ts`
  - `lib/engine/modes.ts`
  - `lib/engine/sequence/result.ts`, only if a shared placeholder helper is cleaner than a second placeholder technique
  - `app/api/analyze/route.ts`
  - `tests/engine/run-shot.test.ts`
  - `tests/api/analyze.test.ts`

**Changes:**
- `AnalyzeInput` gains `shot?: { mode: ShotMode; distanceM: number | null }`.
- The route accepts `mode: "shot"` only with `techniqueId: SHOT_ID` and a valid `shot` object.
- `distanceM` is null, or between 2.7 and 46 (3–50 yd).
- The route returns 400 for:
  - a missing `shot`
  - a bad shot mode
  - an out-of-range distance
  - a `shot` object sent with another mode

- [ ] **Step 1: Write failing tests.**
  - Shot mode runs exactly one pre-check (slowMo) and one main call with the shot schema.
  - The prompt has the mode and distance blocks.
  - The outcome carries `mode`, `distanceM` and the `slowMoFactor` from the pre-check.
  - The route cases above.
  - Single, consistency and sequence behaviour is unchanged.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. They PASS.
- [ ] **Step 5:** Commit `feat(engine): run shot mode through runAnalysis`.

### Task 5: Analyse screen shot mode

**Files:**
- Modify:
  - `app/analyze/AnalyzeFlow.tsx` (and its CSS; extract `ShotOptions.tsx`)
  - `app/analyze/page.tsx` (`?mode=shot`)
  - `lib/analyze/runClientAnalysis.ts`
  - `app/_train/TrainHub.tsx` (a secondary "Analyse a shot" link)
  - tests

**Screen behaviour:**
- The mode control gets a fourth option, "Shot".
- Shot mode shows the three shot modes as a segmented control, the distance chips with "Other", and the mode's filming tips (global plus mode-specific).
- "Analyse" needs a file only.
- `runClientAnalysis` in shot mode:
  - skips measuring and history;
  - sends `techniqueId: SHOT_ID` and `shot`;
  - stores `mode: "shot"`.

- [ ] **Step 1: Write failing tests.**
  - Shot mode sends the sentinel id, the shot mode and the distance in metres.
  - "Other" accepts 3–50 and rejects 2 or 60 with "Enter a distance from 3 to 50 yards."
  - Penalty preselects 12 yd only when no distance was picked.
  - Switching modes keeps a picked distance.
  - `?mode=shot` preselects Shot.
  - The Train link works.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests and the build. They PASS.
- [ ] **Step 5:** Commit `feat(analyze): add shot mode`.

### Task 6: Shot results view with corrections

**Files:**
- Create:
  - `lib/results/shotView.ts`
  - `app/results/[id]/shot/*.tsx` (and CSS)
  - `tests/results/shotView.test.ts`
  - `tests/app/results-shot.test.tsx`
- Modify:
  - `useResultsData.ts` / `ResultsView.tsx` (branch on `"shot"`)
  - `lib/store` (an `analyses.update(id, patch)` if none exists, used for corrections; test it)

**View, top to bottom:**
1. Video with two markers, "Contact" and "Arrival", plus "Set contact here" and "Set arrival here" buttons that use the paused current time.
2. Header: mode label, distance ("18 yd · 16 m" or "Distance not given"), shot type.
3. Goal grid: a 3×3 grid of buttons (role group "Where the shot went") with the chosen zone highlighted, plus a "Missed" row with three buttons. Tapping a zone corrects it.
4. Speed: "62 mph · 100 km/h", labelled "Measured" or "Estimated from power". When capped, it shows the flag text. When estimated, it shows the hint "Add the distance for a measured speed" (only when no distance was given).
5. Keeper levels: one row per level with label, goal chance and verdict label ("Goal", "Likely goal", "Close call", "Likely save", "Saved", "Missed").
6. Shot quality: ScoreDisplay with confidence.
7. Collapsed sections: "Technique", "Flight" (trajectory, curl, power), "Penalty" or "Free kick" extras, "Tips" (tips plus `toNextLevel`).
8. Delete session.

**Corrections:**
- A correction saves `corrections` on the stored record and recomputes the view with `shotSpeed` and `keeperOutcomes`.
- "Reset to the analysis" clears the corrections.
- A refilm shows the refilm card first ("Film again" goes to `/analyze?mode=shot`).
- Missing video behaves as in single mode.
- The time buttons are hidden without a video.

- [ ] **Step 1: Write failing tests.**
  - The view maps every field.
  - Corrections override the model values, and the originals are kept.
  - Tapping a zone changes the verdicts and persists across a reload of the page data.
  - "Set contact here" at the current time changes a measured speed.
  - Reset restores the original values.
  - The estimated-speed hint shows only without a distance.
  - A refilm record shows the refilm card first.
  - A shot record never renders the single view.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests and the build. They PASS.
- [ ] **Step 5:** Commit `feat(results): add shot results view`.

### Task 7: Shots in Progress, kept out of per-technique features

**Files:**
- Create: `lib/progress/shots.ts`
- Modify: the Progress overview (a "Shots" block next to "Sequences"; generalise the block component if that is cleaner), plus tests.

`recentShots(records, n = 10)`:
- Returns non-legacy shot records with ok or refilm outcomes, newest first.
- Each entry is `{ id, createdAt, mode, zone, mph, source, goalChanceSemiPro }`.
- Values use the corrections when present.

The block shows one row per shot: date, mode label, zone label, speed and "vs semi-pro: 64%". Each row links to `/results/<id>`.

The exclusion tests mirror Task 6 of phase 5a, with a shot record in the data.

- [ ] **Step 1: Write failing tests.**
  - The mapping (with and without corrections), the order and the cap.
  - The block renders, links, and is hidden when empty.
  - It shows in the empty state.
  - Every exclusion.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests and the build. They PASS.
- [ ] **Step 5:** Commit `feat(progress): list shot sessions`.

### Task 8: Eval for shot clips, plus a ball-tracking spike

**Files:**
- Modify:
  - `eval/manifest.schema.ts`
  - `scripts/eval/*`
  - `eval/README.md`
  - `tests/eval/*`
- Create:
  - `scripts/spike/ball-track/` (a README plus scripts; not part of the app build)
  - `docs/decisions/0002-ball-tracking.md`

**Eval:**
- A manifest with `mode: "shot"` needs `shot: { mode, distanceM? }` and `expected: { status, zone?, contactTime?, arrivalTime?, toleranceSec? (default 0.1) }`.
- An ok run passes when the zone matches (when given) and both times are within the tolerance (when given).
- The report shows "Zone (expected / got)" and the timing errors.

**Spike (measured, no app integration):**
- On every shot clip in `eval/clips/shot-*`, find the contact and arrival frames and the ball path with each of:
  - (a) MediaPipe Object Detector (EfficientDet-Lite0/2, category "sports ball", every frame, in a dev-only page or a Node script, whichever runs);
  - (b) SAM 3 video tracking on fal.ai with prompt "soccer ball", only if `FAL_KEY` is set (otherwise mark it as skipped);
  - (c) Gemini's times from the eval run.
- Compare each with Konrad's hand-marked times in the manifests.
- Write the results table, cost per clip and a recommendation in the ADR.
- No app code depends on the spike.

- [ ] **Step 1: Write failing tests** for the eval scoring (zone and time tolerance) and the manifest validation.
- [ ] **Step 2:** Run the tests. They FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. They PASS.
- [ ] **Step 5:** Commit `feat(eval): score shot clips`.
- [ ] **Step 6:** Run the spike on the available clips and commit the ADR (`docs: ball tracking spike`). If there are no shot clips yet, commit the scripts and an ADR stub that says so.

---

## Manual steps (Konrad)

- **Film 4–6 shots at an empty goal, from behind the shooter, slightly to one side, with the whole goal in frame.** (changed after final review: side-on hides left/right)
  - Mix the modes, include one in slow motion and one miss.
  - Note the distance and where each shot went.
  - Hand-mark the contact and arrival times; I can help with that from the frames.
- **Decide on SAM 3 via fal.ai.** It needs an account and a `FAL_KEY` in `.env.local`, and the clips are sent to fal.ai. It costs about $0.10–0.40 per clip.
- **Tune the keeper constants after trying real shots.**

## Not in this plan

- Integrating a ball tracker into the app (a later phase, decided by the ADR).
- Drawing the ball's path on the video.
- Real keepers in the video.
- Coach chat or share card for shots.
