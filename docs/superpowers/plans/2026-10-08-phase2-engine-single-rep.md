# FootyCoach rewrite — phase 2 (engine and single-rep) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player picks a technique, uploads a clip from their phone, and gets a single-rep analysis (scored, gated, level-calibrated) on a redesigned results screen with video replay markers — produced by one server-side engine whose model choice is decided by `npm run eval`.

**Architecture:** The browser measures the clip (`lib/measure`, MediaPipe pose) and uploads it through `/api/upload` to the Gemini File API. `/api/analyze` runs `runAnalysis` (`lib/engine`): pre-checks in parallel, early exit on wrong technique, fps choice, prompt assembly from section builders, a structured-output Gemini call validated by Zod with one retry, level calibration and the confidence gate. The result is one of `ok | refilm | wrongTechnique | error`; the browser stores it with the clip via the phase 1 Store. Prompts, keys and model calls never leave the server.

**Tech stack:** Next.js 16.1 App Router, React 19, TypeScript strict, Zod 4 (`z.toJSONSchema`), idb, Vitest + jsdom + Testing Library, `@mediapipe/tasks-vision` 0.10.14, `fetch` to the Gemini REST API (no SDK).

**Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` and addendum `docs/superpowers/specs/2026-10-04-addendum-model-selection.md`. Old-engine reference (values, prompt sections, result shape, upload protocol, pose method): `.superpowers/sdd/phase2-old-engine-facts.md` — read the section a task names; `old/` is read-only.

**Prerequisites (Konrad):** `GEMINI_API_KEY` in `.env.local`; eval clips and baseline from phase 1 Task 3 before Task 13 step 6.

## Global constraints

- All phase 1 constraints still hold (CLAUDE.md): TDD, `npm test` + `npm run build` pass at every commit, tokens only in `app/` and `components/`, sentence case, no exclamation marks, files ≲ 300 lines, `userId: "local"` + `schemaVersion: 1` on stored records.
- Everything that touches a prompt, key or model call lives under `lib/engine/` or `app/api/` and starts with `import "server-only"`. The browser sends ids, a file URI, measurements and the profile; it never receives prompt text.
- Gemini key goes in the `x-goog-api-key` header, never the query string.
- Model strings and the video-processing mode live only in `lib/engine/config/models.ts`, each with a `reviewBy` date. Initial values (addendum): main `gemini-3.8-flash`, video `"fixedFps"`; pre-checks `gemini-3.5-flash-lite`. Re-check IDs on Google's model page when Task 1 starts and record the check date.
- fps table (seconds → fps): ≤5 → 10, ≤10 → 6, ≤20 → 4, ≤40 → 2, longer or unknown → omit. Slow-motion factor ≥4 → 3 if ≤20 s else 2. Clamp sent fps to [0.1, 10]. In `"agentic"` mode no fps is sent.
- Level config (boost / wrong-technique threshold / phase floor): beginner 15/50/40, intermediate 8/65/30, advanced 4/75/20, semi_pro 0/82/10, professional 0/88/5, elite 0/92/0. Unknown → intermediate.
- Slow motion counts when `isSlowMo && confidence >= 60`. Confidence gate: `confidenceScore < 50` → `refilm`. Wrong technique: `isCorrectTechnique === false && confidence >= threshold` → `wrongTechnique`.
- Accept uploads up to 200 MB and 60 s; larger → readable error before upload.
- ngrok must run with access protection (`--basic-auth` or `--oauth`): the app has no accounts and `/api/analyze` spends API credit. Documented in README by Task 8.

## Review focus

1. **Pose tracking fails** (nobody in frame, unsupported GPU, CDN blocked, >15 s): analysis still runs, the measurements prompt section is omitted, results hide "Measured body mechanics". Tests in Task 4 and Task 9.
2. **Model output fails the schema twice** (truncated, wrong types): outcome `error`, a crash-log entry, nothing saved to history. Test in Task 7.
3. **File stays PROCESSING past the poll window, or Google marks it FAILED:** readable error, no hang beyond 90 s. Test in Task 8.
4. **Timestamps the model returns are malformed or past the clip end** (`"0:2"`, `"1:05"` on a 9 s clip, `""`): those markers are skipped, the rest render, "Fix this first" falls back to no jump button. Test in Task 12.
5. **Network drops or the tab closes mid-analysis:** no analysis record and no orphan video are written; the screen offers retry. Test in Task 11.

---

### Task 1: Engine config

**Files:** Create `lib/engine/config/models.ts`, `lib/engine/config/fps.ts`, `lib/engine/config/levels.ts`, `tests/engine/config.test.ts`.

**Interfaces — Produces:**

```ts
type VideoProcessing = "fixedFps" | "agentic";
interface ModelConfig { id: string; reviewBy: string /* ISO date */; costPerMTokIn: number; costPerMTokOut: number }
ENGINE_CONFIG: { main: ModelConfig; precheck: ModelConfig; videoProcessing: VideoProcessing; videoProcessingReviewBy: string }
withOverrides(o: { mainModel?: string; videoProcessing?: VideoProcessing }): typeof ENGINE_CONFIG   // used by eval
fpsForClip(durationSec: number | null, slowMoFactor: number | null): number | null   // null = omit
LEVELS: Record<Level, { boost: number; wrongTechniqueThreshold: number; phaseFloor: number; expectation: string; anchor: string }>
levelConfig(level: string): (typeof LEVELS)[Level]   // unknown → intermediate
```

- [ ] **Step 1:** Look up current model IDs, prices and the agentic-video request field on ai.google.dev (models page and video-understanding page, "agentic" section). Write the confirmed values and the date checked as comments in `models.ts`. If an ID is gone, use its documented successor and note it.
- [ ] **Step 2: Failing tests:** `fpsForClip(5, null) === 10`, `(5.1, null) === 6`, `(20, null) === 4`, `(40, null) === 2`, `(41, null) === null`, `(null, null) === null`, `(8, 4) === 3`, `(30, 8) === 2`, `(8, 2) === 6`; `levelConfig("semi_pro").wrongTechniqueThreshold === 82`; `levelConfig("nope")` equals intermediate; `withOverrides({ videoProcessing: "agentic" }).videoProcessing === "agentic"` and leaves `ENGINE_CONFIG` unchanged.
- [ ] **Step 3:** Run `npx vitest tests/engine/config.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement. `expectation` and `anchor` strings come from the old-engine facts §4 (copy wording, sentence case).
- [ ] **Step 5:** Run tests. Expected: PASS. Commit `feat(engine): add model, fps and level config`.

### Task 2: Result schema and outcome type

**Files:** Create `lib/engine/result.ts`, `tests/engine/result.test.ts`.

**Interfaces — Produces:**

```ts
SingleResultSchema   // Zod, model output; fields from old-engine facts §5 with these changes:
//   wrongSkillDetected/wrongSkillReason → wrongTechniqueDetected/wrongTechniqueReason
//   + contactAt: string ("m:ss", the ball-contact moment)
//   improvements[i] + timestamp: string ("m:ss", where the fault is visible)
//   spaceAwareness optional; all numeric scores int 0–100
type SingleResult = z.infer<typeof SingleResultSchema>
type AnalysisOutcome =
  | { status: "ok"; result: SingleResult & { proScores?: Record<string, number>; matchedProId?: string; measurements?: Measurements } }
  | { status: "refilm"; reason: string; filmingTips: string[]; result: SingleResult }
  | { status: "wrongTechnique"; detected: string; reason: string; confidence: number }
  | { status: "error"; message: string }
toResponseJsonSchema(schema: z.ZodType): object   // z.toJSONSchema, stripped of keys Gemini rejects ($schema, additionalProperties)
```

`Measurements` is defined in Task 9 (`lib/measure/types.ts`); create that file here with the type only so this task compiles: `{ actionTimeSec: number; torsoLeanSetup: number | null; torsoLeanAction: number | null; torsoLeanFollow: number | null; leftKneeAction: number | null; rightKneeAction: number | null; twistAction: number | null; armSpreadAction: number | null; headTiltAction: number | null; framesTracked: number; framesTotal: number }` (null, never NaN).

- [ ] **Step 1: Failing tests:** a full valid result parses; a result missing `contactAt` fails; `overallScore: 101` fails; `toResponseJsonSchema(SingleResultSchema)` has no `$schema` or `additionalProperties` keys at any depth and lists `overallScore` in `required`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(engine): add single-rep result schema and outcome type`.

### Task 3: Calibration and confidence gate

**Files:** Create `lib/engine/postprocess.ts`, `tests/engine/postprocess.test.ts`.

**Interfaces:** Consumes Task 1 `levelConfig`, Task 2 types, phase 1 `getTechnique`. Produces:

```ts
applyLevel(result: SingleResult, level: string): SingleResult
gate(result: SingleResult, techniqueId: string): AnalysisOutcome   // ok | refilm | wrongTechnique
```

- [ ] **Step 1: Failing tests:** beginner boost turns 70 into 85 and 95 into 100; phase scores below the floor rise to it, others unchanged; `applyLevel` leaves a result untouched when `overallScore === 0` or `wrongTechniqueDetected`; `gate` with `confidenceScore: 49` → `refilm` whose `filmingTips` are the technique's tips (max 4) and `reason` is `confidenceReason`; 50 → `ok`; `wrongTechniqueDetected: true` from the main call → `wrongTechnique` with `confidence: 100` and `detected: ""`.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement (pure). **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(engine): add level calibration and confidence gate`.

### Task 4: Prompt section builders

**Files:** Create `lib/engine/prompts/sections.ts` (and split by concern if it passes ~300 lines), `lib/engine/prompts/single.ts`, `tests/engine/prompts.test.ts`.

**Interfaces — Produces:**

```ts
interface PromptCtx { technique: Technique; profile?: Profile; level: string; pro?: Pro; proPlayer?: Player; previous?: { score: number; createdAt: string; nextStep?: string; count: number }; slowMoFactor: number | null; measurements: Measurements | null; videoProcessing: VideoProcessing }
type PromptSection = (ctx: PromptCtx) => string | null   // null = omit
SINGLE_SECTIONS: PromptSection[]   // order = old-engine facts §5, items 1–13
buildPrompt(sections: PromptSection[], ctx: PromptCtx): string   // non-null sections joined by "\n\n"
```

Old wording is reused (facts §5), with these fixes: left-foot mirroring triggers on `profile.foot === "left"`; measurements section omitted when `measurements` is null and each null metric line omitted; required-sections asks for `contactAt` and a `timestamp` per improvement; in `agentic` mode the timestamp-cues section asks the model to locate the contact moment itself.

- [ ] **Step 1: Failing tests:** one test per builder that has a condition — profile with `foot: "left"` includes the mirror line, `"right"` does not; no profile → profile section null; no previous → null; slow-mo 4 → section mentions "4x"; measurements null → no "Measured body mechanics" text; a metric `null` → its line absent; dribbling technique includes space awareness, shooting does not; checklist and phases list every item of the technique; level section includes the level's anchor text. `buildPrompt` skips nulls and never contains "undefined" or "null".
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(engine): add prompt section builders`.

### Task 5: Pre-checks

**Files:** Create `lib/engine/prechecks.ts`, `tests/engine/prechecks.test.ts`.

**Interfaces — Produces:**

```ts
interface Precheck<T> { id: "slowMo" | "wrongTechnique" | "proScores"; prompt(ctx: PromptCtx & { pros: Pro[] }): string; schema: z.ZodType<T> }
slowMoCheck: Precheck<{ isSlowMo: boolean; estimatedFactor: 1 | 2 | 4 | 8; confidence: number; reason: string }>
wrongTechniqueCheck: Precheck<{ isCorrectTechnique: boolean; detectedTechnique: string; confidence: number; reason: string }>
proScoresCheck: Precheck<{ scores: Record<string, number>; matchedProId: string; reasoning: string }>
slowMoFactorFrom(r | null): number | null           // confidence ≥ 60 and isSlowMo → estimatedFactor || 2
isWrongTechnique(r | null, level: string): boolean   // threshold from levelConfig
pickPro(r | null, pros: Pro[]): string | undefined  // valid matchedProId, else argmax, else undefined
```

Prompts reuse old wording (facts §2). Pro scoring runs only when there are ≥2 pros.

- [ ] **Step 1: Failing tests:** `slowMoFactorFrom({isSlowMo:true,estimatedFactor:4,confidence:59,…}) === null`, at 60 → 4; `isWrongTechnique` at confidence 81 for semi_pro → false, 82 → true, `isCorrectTechnique: true` → false, null → false; `pickPro` with an unknown `matchedProId` returns the highest-scoring id; wrong-technique prompt contains the first three checklist items.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(engine): add pre-checks`.

### Task 6: Gemini client

**Files:** Create `lib/engine/gemini.ts`, `tests/engine/gemini.test.ts`.

**Interfaces — Produces:**

```ts
interface GenerateArgs<T> { model: string; fileUri: string; mimeType: string; prompt: string; fps: number | null; videoProcessing: VideoProcessing; schema: z.ZodType<T>; maxOutputTokens?: number /* default 8192 */ }
interface Usage { inputTokens: number; outputTokens: number }
type GenerateResult<T> = { ok: true; value: T; usage: Usage } | { ok: false; kind: "http" | "empty" | "schema" | "timeout"; message: string; usage?: Usage }
generateJson<T>(args: GenerateArgs<T>, fetchImpl?: typeof fetch): Promise<GenerateResult<T>>
```

`POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`. Parts: `fileData` (+ `videoMetadata.fps` when `fps` is set and mode is fixedFps; + the agentic field confirmed in Task 1 when mode is agentic), then text. `generationConfig: { maxOutputTokens, responseMimeType: "application/json", responseJsonSchema: toResponseJsonSchema(schema) }`. Parse text, validate with Zod; on JSON or schema failure retry once; 120 s timeout via `AbortSignal.timeout`. Usage from `usageMetadata`.

- [ ] **Step 1: Failing tests (mocked fetch):** request URL has no `key=`; header carries the key; fps 6 → `videoMetadata.fps: 6`; agentic → no `videoMetadata.fps` and the agentic field present; first response invalid JSON, second valid → `ok: true` with two fetch calls; two invalid → `{ ok: false, kind: "schema" }`; HTTP 429 → `kind: "http"` without retry; empty candidates → `kind: "empty"`.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(engine): add Gemini structured-output client`.

### Task 7: runAnalysis

**Files:** Create `lib/engine/modes.ts`, `lib/engine/run.ts`, `tests/engine/run.test.ts`.

**Interfaces — Produces:**

```ts
interface ModeConfig<R> { id: "single" | "consistency" | "sequence" | "shot"; prechecks: Precheck<unknown>[]; sections: PromptSection[]; schema: z.ZodType<R>; postProcess(raw: R, ctx: RunCtx): AnalysisOutcome }
SINGLE_MODE: ModeConfig<SingleResult>
interface AnalyzeInput { mode: "single"; techniqueId: string; fileUri: string; mimeType: string; durationSec: number | null; measurements: Measurements | null; profile?: Profile; previous?: PromptCtx["previous"] }
interface RunDeps { generate: typeof generateJson; config: typeof ENGINE_CONFIG; content: { getTechnique; getPros; getPlayer } }
runAnalysis(input: AnalyzeInput, deps: RunDeps): Promise<{ outcome: AnalysisOutcome; usage: Usage; calls: number; signals: { slowMoFactor: number | null; fps: number | null } }>
```

Steps (spec): run pre-checks in parallel on the precheck model, no fps, each failure → null; wrong technique → return `wrongTechnique` (no main call); fps from `fpsForClip` (fixedFps only); build prompt; main call; on `ok: false` → `error` with a user-readable message; `applyLevel` then `gate`; attach `proScores`, `matchedProId`, `measurements`. Pros come from `getPros(techniqueId, profile?.proGender ?? "all")`.

- [ ] **Step 1: Failing tests (fake `generate`):** wrong-technique pre-check above threshold → `wrongTechnique`, main call never made; a failing pre-check still yields `ok`; slow-mo 4 on a 12 s clip → main call fps 3; agentic config → main call fps null; main `schema` failure → `error` and message has no raw model text; confidence 40 → `refilm`; usage sums all calls; unknown techniqueId → `error` without any call.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(engine): add runAnalysis pipeline`.

### Task 8: API routes

**Files:** Create `app/api/upload/route.ts`, `lib/engine/files.ts`, `app/api/analyze/route.ts`, `tests/api/upload.test.ts`, `tests/api/analyze.test.ts`; modify `README.md` (dev + ngrok with access protection, `.env.local` keys).

**Interfaces — Produces:**

```ts
// lib/engine/files.ts
uploadToGemini(body: ReadableStream<Uint8Array>, meta: { bytes: number; mimeType: string }, fetchImpl?): Promise<{ ok: true; fileUri: string; mimeType: string; expiresAt: string } | { ok: false; message: string }>
// POST /api/upload — raw body = clip bytes; headers Content-Type, Content-Length → 200 { fileUri, mimeType, expiresAt } | 4xx/5xx { message }
// POST /api/analyze — JSON AnalyzeInput (Zod-validated) → 200 { outcome: AnalysisOutcome } | 400 { message }
```

Upload: resumable start → PUT the stream (`duplex: "half"`, no full buffering) → poll file state every 2 s up to 45 times (90 s) → ACTIVE. Reject > 200 MB with 413 and `That clip is too large. Trim it under 60 seconds.` Route files export `maxDuration` ≥ 150 and `runtime = "nodejs"`.

- [ ] **Step 1: Failing tests (mocked fetch):** upload happy path returns the URI; FAILED state → message `Google couldn't process this clip. Try a shorter clip or a different format.`; still PROCESSING after 45 polls → `Processing took too long. Try again.` (use fake timers); 201 MB → 413 without calling Google; analyze with a missing `techniqueId` → 400; analyze passes a valid body to `runAnalysis` (mocked) and returns its outcome; no response body ever contains the prompt text.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(api): add upload and analyze routes`.

### Task 9: Measurement layer

**Files:** Create `lib/measure/types.ts` (fill in from Task 2), `lib/measure/pose/math.ts`, `lib/measure/pose/summary.ts`, `lib/measure/pose/landmarker.ts`, `lib/measure/pose/frames.ts`, `lib/measure/measureClip.ts`, `tests/measure/*.test.ts`. Add dependency `@mediapipe/tasks-vision@0.10.14`.

**Interfaces — Produces:**

```ts
type Landmark = { x: number; y: number; visibility?: number }
angleAt(a, b, c): number | null; torsoLean(lm: Landmark[]): number | null; twist(lm): number | null; armSpread(lm): number | null; headTilt(lm): number | null   // null instead of NaN
isTracked(lm: Landmark[] | null): boolean            // mean visibility of 11,12,23,24,25,26,27,28 > 0.5
actionFrameIndex(frames: (Landmark[] | null)[]): number | null
summarize(frames: (Landmark[] | null)[], times: number[]): Measurements | null   // < 4 tracked → null
measureClip(file: Blob, opts?: { timeoutMs?: number /* 15000 */; numFrames?: number /* 12 */ }): Promise<Measurements | null>   // never throws
```

Port the method from old-engine facts §8 (pixel space, same landmarks and formulas). `landmarker.ts` imports the npm package (dynamic import, browser only), loads wasm and the lite model from the URLs in facts §8, singleton cleared on failure, GPU delegate with CPU fallback. `frames.ts` samples 12 frames at `dur*(0.05+0.9*i/11)` with the iOS seek fallbacks.

- [ ] **Step 1: Failing tests (pure parts):** a straight leg gives a knee angle of 180; a degenerate vector returns null; `isTracked` threshold at 0.5 exact is false; `actionFrameIndex` picks the frame with the largest limb displacement and ignores untracked neighbours; `summarize` with 3 tracked frames → null; with synthetic frames → expected rounded values; `measureClip` with a landmarker that throws → null, and with one that never resolves → null after `timeoutMs` (inject via a test seam).
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS.
- [ ] **Step 5:** Commit `feat(measure): add pose measurement layer`.

### Task 10: VideoPlayer with markers

**Files:** Create `components/ui/VideoPlayer.tsx` + `.module.css`, `lib/time.ts`, `tests/components/VideoPlayer.test.tsx`, `tests/lib/time.test.ts`; export from `components/ui/index.ts`.

**Interfaces — Produces:**

```ts
parseTimestamp(s: string): number | null      // "0:02" → 2, "1:05" → 65, "12" → 12, "0:2" → null, "" → null
interface Marker { id: string; timeSec: number; label: string; kind: "contact" | "fix" }
VideoPlayer({ src: string; markers: Marker[]; durationSec?: number }) — forwardRef<{ seekTo(sec: number): void }>
```

Native `<video controls playsInline>`; markers are buttons positioned on a track by `--pos` (custom property); clicking seeks; markers past `durationSec` are not rendered.

- [ ] **Step 1: Failing tests:** `parseTimestamp` cases above; markers render as buttons named by label; clicking one sets `currentTime`; a marker beyond `durationSec` is absent; ref `seekTo(3)` sets `currentTime` to 3.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement with tokens only. **Step 4:** Run tests and `npm run check-styles`. PASS.
- [ ] **Step 5:** Commit `feat(ui): add video player with timeline markers`.

### Task 11: Analyze screen

**Files:** Create `app/analyze/page.tsx`, `app/analyze/AnalyzeFlow.tsx` + `.module.css`, `lib/analyze/runClientAnalysis.ts`, `tests/analyze/runClientAnalysis.test.ts`, `tests/app/analyze.test.tsx`; modify `app/page.tsx` (add an "Analyse a clip" primary link).

**Interfaces — Produces:**

```ts
type Stage = "measuring" | "uploading" | "analysing" | "saving"
runClientAnalysis(file: File, techniqueId: string, deps: { store: Store; measure: typeof measureClip; fetchImpl?: typeof fetch; onStage(s: Stage): void }): Promise<{ ok: true; analysisId: string } | { ok: false; message: string; outcome?: AnalysisOutcome }>
```

Flow: validate size/duration (Global constraints) → measure and upload in parallel → POST `/api/analyze` with profile and previous attempt (from `store.analyses.list({ techniqueId })[0]`) → on `ok` or `refilm`: `store.videos.save` then `store.analyses.put({ mode: "single", techniqueId, level, result: outcome, videoId })` → `{ ok: true, analysisId }`. `wrongTechnique` and `error` are shown in place and not saved. Writes happen only after the outcome arrives; a failed save of the analysis deletes the just-saved video. Screen: technique picker grouped by category (`techniqueIndex`), file input (camera and library), one primary "Analyse" button, stage text, then `router.push("/results/<id>")`.

- [ ] **Step 1: Failing tests:** happy path saves one video and one analysis and returns its id; `wrongTechnique` saves nothing and returns the outcome; fetch rejecting mid-analysis saves nothing and returns `Connection lost. Try again.`; 201 MB file → error before any fetch; video quota `{ ok: false }` still saves the analysis without `videoId`; stages are reported in order.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run tests and build. PASS.
- [ ] **Step 5:** Commit `feat(analyze): add analyse screen and client flow`.

### Task 12: Results screen

**Files:** Create `app/results/[id]/page.tsx`, `app/results/[id]/ResultsView.tsx`, `app/results/[id]/sections/*.tsx` (+ `.module.css`), `lib/results/markers.ts`, `tests/results/markers.test.ts`, `tests/app/results.test.tsx`.

**Interfaces — Produces:** `buildMarkers(result: SingleResult, durationSec?: number): Marker[]` — contact marker from `contactAt`, one `fix` marker per improvement with a parseable in-range timestamp.

Order (spec): video player with markers → ScoreDisplay (score, level, delta vs previous analysis of the same technique, confidence) → one "Fix this first" card (first improvement; "Show me" button seeks to its timestamp when it has one) → closest pro in one line (link to `/pros/<proId>` placeholder text only, no route yet) → collapsed Sections: phase scores (PhaseBar), all fixes and strengths, measured body mechanics (only when measurements exist), drill and path to 90+. Refilm outcome: refilm card with reason, filming tips, "Film again" primary button, "Show the analysis anyway" secondary. Legacy records (`legacy: true`): score, phases and strengths only. Missing video (evicted): no player, a note `This clip is no longer stored.` "Ask your coach" arrives in phase 4: not rendered.

- [ ] **Step 1: Failing tests:** `buildMarkers` skips `"0:2"`, `""` and `"1:05"` on a 9 s clip; results render in the order above (query headings); "Show me" seeks the player; delta shows `+6` against a previous 66 → 72; refilm record shows the refilm card first; evicted video shows the note; legacy record renders without crashing.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement with the phase 1 `components/ui` set, Task 10's VideoPlayer and tokens. **Step 4:** Run tests and build. PASS.
- [ ] **Step 5:** Commit `feat(results): add redesigned results screen with replay markers`.

### Task 13: Eval runner

**Files:** Create `scripts/eval/run.ts`, `scripts/eval/args.ts`, `scripts/eval/score.ts`, `scripts/eval/uploads.ts`, `scripts/eval/report.ts`, `tests/eval/*.test.ts`; modify `eval/manifest.schema.ts` (optional `expected.contactAt: number`), `package.json` (`"eval": "tsx scripts/eval/run.ts"`), `.gitignore` (`eval/.cache/`, keep `eval/runs/` committed).

**Interfaces — Produces:**

```ts
parseArgs(argv: string[]): { configs: { mainModel: string; videoProcessing: VideoProcessing }[]; runs: number /* 3 */; only?: string[] }
//   --model <id> --video <fixedFps|agentic>; --compare → configs A, B, C from the addendum; default = ENGINE_CONFIG
clipPasses(manifest: ClipManifest, outcomes: AnalysisOutcome[]): { pass: boolean; medianScore?: number; reasons: string[] }
needsUpload(entry: { uploadedAt: string } | undefined, now: Date): boolean   // missing or older than 47 h
writeReport(runs: ConfigRun[], dir = "eval/runs"): { jsonPath: string; mdPath: string }
```

Pass rules: status must match `expected.status` in the majority of runs; `scoreRange` checks the median `overallScore`; `mustMention` terms (case-insensitive) must appear in improvements of the median run; `reps` (phase 3) ignored with a note; `slowMotion` expects the slow-mo pre-check to have fired (expose it in `runAnalysis`'s return as `signals.slowMoFactor`). Contact accuracy: |parse(contactAt) − expected.contactAt| ≤ 0.3 s. Report per config: pass/fail per clip, median vs `baseline` median, contact hits, refilm and wrong-technique accuracy, total tokens, estimated cost per analysis (Task 1 prices). Calls `runAnalysis` directly with real `generateJson` (no HTTP server needed).

- [ ] **Step 1: Failing tests:** `parseArgs(["--compare"])` yields three configs in A, B, C order; `clipPasses` for a `fault` clip passes only when the median run mentions the term; majority status with 2 of 3 `refilm` → status refilm; `needsUpload` at 47 h 1 min → true, 46 h → false; report markdown has one row per clip per config and a cost column.
- [ ] **Step 2:** Run. FAIL. **Step 3:** Implement. **Step 4:** Run. PASS. Commit `feat(eval): add eval runner with model comparison`.
- [ ] **Step 5:** Run `npm run eval -- --only <one clip>` once with a real key to smoke-test (skip if the key or clips are missing; note it).
- [ ] **Step 6 (manual, Konrad's clips + key):** `npm run eval -- --compare`. Commit the reports.

### Task 14: Model decision record

**Files:** Create `docs/decisions/0001-analysis-model.md`; modify `lib/engine/config/models.ts` if the winner differs.

- [ ] **Step 1:** Apply the addendum selection rule to the Task 13 reports: highest pass rate wins; ties → cheaper; a preview model wins only with ≥ 2 more clips passing than both Flash configs. The new engine must be at or above the old-app baseline.
- [ ] **Step 2:** Write the ADR (context, options A–C with pass rate, median delta vs baseline, contact hits, cost per analysis; decision; consequences; review date). Set the winning config.
- [ ] **Step 3:** `npm test`, `npm run build`. Commit `docs: record analysis model decision`.

---

## Not in this plan

Consistency mode (phase 3), coaching chat and `/api/chat`, history and progress screens, drills, badges UI and share cards (phase 4), sequence mode and shot analyser with ball and goal tracking (phase 5).
