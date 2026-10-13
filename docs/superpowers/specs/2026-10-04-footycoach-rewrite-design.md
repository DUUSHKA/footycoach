# FootyCoach rewrite — design spec

Oct 4, 2026 · Konrad · Status: approved

## Goals and decisions

FootyCoach is being rewritten from scratch in the same stack, for one reason: a cleaner codebase and a better, calmer design. Analysis quality must at least match the old app, proven by the eval set.

Decisions made:

- **Audience:** individual players. Clubs are a possible later direction; the only concession now is a `userId` on every record.
- **Player names:** real professional names stay.
- **Approach:** rewrite from scratch, reusing old code and data selectively.
- **Stack:** Next.js, React, TypeScript (strict). No stack change.
- **Users:** just the developer for now, on a local machine reached by ngrok.
- **Design direction:** clean and minimal, like a pro coaching tool.
- **Features at parity:** all four analysis modes (single-rep with pro comparison, consistency, shot analyser, sequence) and all supporting features (coaching chat, progress and history, drill library and training plan, badges and share cards).

Non-goals for this rewrite: hosting, accounts, a server database, club or team features, app-store packaging, and rewriting pro content beyond mechanical fixes.

## Architecture

Three folders with one job each: `lib/measure` and `lib/store` in the browser, `lib/engine` on the server, and `content/` as validated data.

```text
Phone browser                    Next.js server (local)           External services
--------------                   ----------------------           -----------------
Screens  ----------------------> /api/upload  -----------------> Gemini File API
  |  \                           /api/analyze + engine  -------> Gemini models (cheap + capable)
  v   \                             |
Measure -- measurements -------->   v
(pose, ball, goal)               Content (techniques, players, drills)
Store (IndexedDB:                /api/chat  --------------------> Anthropic (chat model)
records, videos)
```

The browser measures the clip and keeps history; every prompt, key and model call lives on the server. No file holds more than one responsibility.

## Analysis engine

All four modes run through one shared pipeline; each mode is a small configuration, not its own code path.

**Browser side (`lib/measure/`).** Pose tracking (MediaPipe), colour ball tracking and goal detection, carried over from the old app. These need the local file and cost nothing. Output is one plain `Measurements` object; no React inside. The browser also uploads the clip to Google's File API via `/api/upload`.

**Server side (`lib/engine/`).** Everything that touches a prompt or an API key. The browser calls one route, `/api/analyze`, with the mode, technique id, file URI, measurements and profile, and receives a finished result. Prompts never reach the browser.

```ts
interface ModeConfig<R> {
  id: "single" | "consistency" | "sequence" | "shot";
  prechecks: Precheck[];
  promptSections: PromptSection[];
  schema: Schema<R>;
  postProcess: (raw: R, ctx: Ctx) => R;
}
```

`runAnalysis(mode, input)` steps:

1. Run the mode's pre-checks in parallel; each returns null on failure.
2. Note whether wrong-technique detection fires above its level threshold. (Changed Oct 13, 2026: the pre-check alone misfired on a correct side-on clip, so the clip is only rejected as `wrongTechnique` when the main analysis also detects the wrong technique; otherwise the flag is logged as a diagnostic.)
3. Choose the fps sampling rate from the clip-length table (slow-motion capped at 2–3 fps).
4. Assemble the prompt from the mode's sections.
5. Call the capable-tier model with structured output (`responseSchema`).
6. Validate against the same schema; retry once on failure.
7. Apply level boosts and phase floors.
8. Apply the confidence gate (below 50 → refilm).

**Result type.** Always one of `ok`, `refilm` (with reason), `wrongTechnique`, or `error`. Screens render the variant; they never interpret partial data. Errors go to the crash log.

**Configuration.** Model strings (with a review date), the fps table and level calibration live in `lib/engine/config/`. Pre-checks stay on the cheap tier at default fps. Coaching chat and diagrams use `/api/chat`, which also builds its prompt server-side.

## Content layer

Content becomes validated, co-located data so orphaned keys and dead ids can no longer happen.

**Techniques.** One entry per technique holds its meta, phases, visual checklist and filming tips together. Files are split by category: `content/techniques/shooting.ts` and seven siblings.

**Players.** A `players` registry stores each real player once: id, full name, short name, gender. Pro entries reference `playerId` and add the technique-specific emoji, style, description, six cues and four mechanics fields. Gender filtering reads the field, not an `f_` id prefix.

**Drills.** Reference techniques by id, validated like everything else. Old drills had no id (completions were keyed by category and list position), so migration generates a slug id and keeps the old key as `legacyKey` for importing history.

**Validation.** Zod schemas define every shape. `npm run check-content` runs as a prebuild step.

| Check | Severity |
| --- | --- |
| Duplicate ids; references to missing techniques or players | Build fails |
| Pro without exactly 6 cues or 4 mechanics fields | Build fails |
| Technique missing phases, checklist or filming tips | Build fails |
| Mean cue overlap above 0.20 in a technique | Warning |
| Cue text repeated verbatim across 3+ pros | Warning |
| Technique with fewer than 3 pros | Warning |
| Technique with no female pros | Warning |

**Loading.** Full pro text is used server-side for prompts. The client loads a light index (names, emoji, categories) and fetches full pro detail per category when the Pro Library opens.

**Gender filter fallback.** If the filter leaves a technique with no pros (19 techniques for "Women" today), analysis falls back to all pros and the UI says so.

**Migration.** A one-time script converts the old `pros.ts` and `categories.ts`, builds the player registry, and prints the warning report. Only mechanical fixes happen during migration (for example distinct short names for Moisés and Linda Caicedo). The warning report becomes the content backlog.

## Storage

All persistence goes through one `Store` module in `lib/store/`, backed by IndexedDB, so a server database can replace it later without touching screens.

**Access.** Screens use hooks (`useHistory`, `useProfile`, `useStorageUsage`) and never call IndexedDB directly.

**Records.** Every record carries `userId: "local"` and a `schemaVersion`; format changes ship with a migration.

| Record | Contents |
| --- | --- |
| Analysis | id, mode, techniqueId, level, full result, videoId, createdAt |
| Video | clip blob, duration, pinned flag |
| Profile | name, age, height, weight, foot, level, position, units, gender preference |
| Drill completion | drillId, date |
| Badge | badgeId, earnedAt |
| Crash log | timestamp, context, message |

**Today's training.** Analyses are grouped by date in the UI. No separate session record.

**Videos.** Each analysed clip is saved and linked to its analysis, which powers replay cues. The app requests persistent storage, keeps up to about 1 GB, evicts the oldest unpinned clips first, and shows usage on the profile screen.

**Backup and import.** An export/import button writes and reads a JSON file of all records except videos. The old app gets one small export function so existing history can be imported: skill history, shot history, profile and completed drills. The old app never stored badges, so they are recomputed from the imported history.

**ngrok domain.** Browser storage is tied to the exact origin, so a changing ngrok URL resets history. Use a fixed ngrok domain for both the old and new app.

## Design system and results screen

The look is clean and minimal, like a pro coaching tool: neutral surfaces, one accent, numbers and video as the focus.

**Tokens.** One token file defines colour, type scale, spacing (8 px grid) and radii, with light and dark themes from day one. No inline styles. Starting proposal: pitch green accent on near-white, tabular figures for numbers.

**Components.** Button, Card, expandable Section, ScoreDisplay, PhaseBar, and VideoPlayer with timeline markers. Every screen is composed from these.

**Results screen, top to bottom:**

1. Video player with markers: contact moment plus one marker per fix.
2. Score with level, change since last attempt, and confidence.
3. One "Fix this first" card with a button that jumps to its timestamp.
4. Closest pro in one line, tapping through to the comparison.
5. Collapsed sections: phase scores, all fixes and strengths, measured body mechanics, drill and path to 90+.
6. "Ask your coach" button for the chat.

The analysis content stays complete; only the order and default visibility change. Other screens (onboarding, history, libraries, profile) follow the same rule: one primary action per screen.

## Testing

Three layers, fastest first; the eval set is the bar the rewrite must meet.

**Unit tests (Vitest, every change).** Level boosts and floors, the fps table, the confidence gate, each prompt section builder, schema validation, and storage migrations.

**Content checks (every build).** `check-content` from the content layer.

**Eval set (`npm run eval`, before and after prompt or model changes).** About 12 clips filmed once, each with a manifest stating the expected status, score range and faults that must be mentioned. Each clip runs three times; the median counts. Results are saved per run for comparison.

| Clips | Case | Expected |
| --- | --- | --- |
| 3 | Clean execution | Score within the level's range |
| 3 | Known fault | Fault named in fixes |
| 2 | Wrong technique | `wrongTechnique` |
| 2 | Poor filming | `refilm` |
| 1 | Slow motion | Detected; capped fps |
| 1 | Consistency set, 4 reps | 4 reps scored |

**Baseline.** Before any rebuilding, run the clips through the old app and record its results in the manifests. Google File API uploads expire after 48 hours, so the eval script re-uploads stale clips.

**Deferred.** Browser end-to-end tests. Computer-vision tests arrive with the shot analyser.

## Build order and carry-over

Work proceeds in five phases, each ending with the eval set passing at or above baseline. Each phase gets its own implementation plan.

1. **Baseline and foundations:** record the old app's eval results; scaffold the new app; content migration and checks; tokens and core components; Store module.
2. **Engine and single-rep:** measurement layer, engine, `/api/analyze`, the redesigned results screen with video replay.
3. **Consistency mode:** a new mode config plus its results view.
4. **Supporting features:** progress and history, coaching chat, saved-video replay across history, drill library and training plan, then badges and share cards.
5. **Sequence mode, then shot analyser:** shot analyser last, bringing ball tracking, goal detection and physics over once the engine is stable.

| Old asset | Treatment |
| --- | --- |
| `pros.ts`, `categories.ts` | Migrated by script into the new content model |
| Prompt wording, level rubrics, confidence rubric | Reused, split into prompt section builders |
| fps table, level boosts and floors, wrong-technique thresholds | Reused as engine config |
| MediaPipe pose code (`lib/video.ts`) | Reused in `lib/measure/` with tests added |
| Ball tracking, goal detection, physics | Reused in phase 5 |
| Upload route (resumable File API upload) | Reused nearly as-is |
| UI components and `page.tsx` screens | Rebuilt on the new design system |
| localStorage helpers | Replaced by the Store; one export function added to the old app |
