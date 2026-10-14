# Eval clips

Each filmed clip lives in its own folder under `eval/clips/<name>/`.

1. Create the folder. The folder name must equal the `name` in `manifest.json`.
2. Put the video in as `clip.mp4` or `clip.mov` (iPhone clips, uploaded as `video/quicktime`). Both are gitignored, so only the manifest is committed.
3. Write `manifest.json` (schema: `eval/manifest.schema.ts`): `techniqueId`, `level`, `mode`, `case`, and `expected`.
4. The case decides which expected rules apply:
   - `clean`: needs `expected.scoreRange` [min, max], status `ok`
   - `fault`: needs `expected.mustMention` (what the feedback must call out), status `ok`
   - `consistency`: needs `expected.reps`, status `ok`, and `mode` must be `consistency` (and `mode: consistency` needs this case)
   - `slow_motion`: status `ok` and `expected.slowMotion: true`
   - `wrong_technique`: status `wrongTechnique`
   - `poor_filming`: status `refilm`
   - `scoreRange` values are integers from 0 to 100, min not above max
5. After running the old app, add `baseline.runs` and `baseline.recordedAt`.
6. Run `npm test` to validate every manifest. A folder without `manifest.json` fails the test (hidden entries and `.gitkeep` are ignored).

## Running the eval

`npm run eval` needs `GEMINI_API_KEY` (read from `.env.local` if present) and at least one clip folder with `manifest.json` and `clip.mp4` or `clip.mov`. It exits with code 1 and a one-line message otherwise.

- `npm run eval`: the default engine config (`lib/engine/config/models.ts`), 3 runs per clip.
- `--model <id> --video <fixedFps|agentic>`: one config. `--model` alone keeps the default video mode.
- `--compare`: configs A (`gemini-3.8-flash` fixedFps), B (`gemini-3.8-flash` agentic), C (`gemini-3.1-pro-preview` fixedFps). Not combinable with `--model` or `--video`.
- `--runs N`: analyses per clip (default 3). `--only a,b`: only those clip names.

Pass rules: the majority status over the runs must equal `expected.status` (a tie is "no majority status" and fails); `scoreRange` is checked on the median `overallScore`; `mustMention` terms must appear (case-insensitive) in the improvements of the median run; `slow_motion` clips need the slow-motion pre-check to fire in most runs. `consistency` clips run in consistency mode: the majority status must match, and the median `repsDetected` over ok runs must equal `expected.reps`; `scoreRange`, when present, is checked on the median `sessionScore`. An even number of ok runs can give a half-rep median (for example 3.5), which fails the reps check. `mustMention` is not used for them.

Optional manifest fields:
- `expected.contactAt` (seconds): a "contact hit" is a median-run `contactAt` within 0.3 s of it. It is reported, not part of pass/fail.
- `durationSec` (top level, number > 0): the clip length, used for the fps choice. Without it the eval passes `null` (no ffprobe is used).

Uploads are cached in `eval/.cache/uploads.json` (gitignored) per clip name and reused until 47 h old or until the file size changes.

Reports go to `eval/runs/<ISO timestamp, colons as dashes>--<config label>.json` and `.md`. With `--compare` one pair labelled `compare` holds all three configs plus a comparison table. Cost prices tokens per model actually called (pre-checks at the pre-check model's rate), using `ENGINE_CONFIG` prices and `EXTRA_MODEL_PRICES` in `lib/engine/config/models.ts` for other models; an unknown model shows `n/a`. Cost per analysis divides by runs that returned an outcome; crashed runs are listed apart. The report has a Reps column ("expected / got", `-` for single clips). A bad manifest is reported and skipped (an error row).

## Sequence clips

A sequence clip has several different techniques back to back. Film it, then use a folder named `seq-<something>`:

```json
{
  "name": "seq-cruyff-stepover-croqueta",
  "techniqueId": "sequence",
  "level": "intermediate",
  "mode": "sequence",
  "case": "sequence",
  "expected": {
    "status": "ok",
    "techniques": ["cruyff_turn", "stepover", "croqueta"],
    "scoreRange": [50, 80]
  },
  "hints": ["cruyff_turn", "stepover", "croqueta"],
  "durationSec": 18
}
```

- `mode` and `case` must both be `"sequence"`, and `techniqueId` must be `"sequence"`.
- `expected.techniques` is required: ordered catalogue technique ids (see `content/techniques/`). `expected.status` is `ok`.
- `hints` (optional): the ordered technique ids sent to the analysis as the player's hints.
- `scoreRange` (optional): checked on the median `overallScore` of the ok runs.
- Pass rule: an ok run passes when `expected.techniques` is an ordered subsequence of the detected technique ids (other ids may sit between) and at most one extra technique was detected. The clip passes when the majority status matches and more than half of the ok runs pass.
- The report has a "Techniques (expected / got)" column with both id lists in order (the got list is from the median run); it is `-` for other clips.
- Run one with `npm run eval -- --only seq-cruyff-stepover-croqueta`.

## Shot clips

A shot clip is one shot at an empty goal, filmed from behind the shooter, slightly to one side, with the whole goal in frame. Use a folder named `shot-<something>`:

```json
{
  "name": "shot-openplay-11m-tl",
  "techniqueId": "shot",
  "level": "intermediate",
  "mode": "shot",
  "case": "shot",
  "shot": { "mode": "openplay", "distanceM": 11 },
  "expected": {
    "status": "ok",
    "zone": "TL",
    "contactTime": 1.2,
    "arrivalTime": 1.73,
    "toleranceSec": 0.1
  },
  "durationSec": 6
}
```

- `mode` must be `"shot"` and `techniqueId` must be `"shot"`. `case` is `"shot"` (status `ok`) or `"poor_filming"` (status `refilm`); case `"shot"` needs mode `"shot"`.
- `shot` is required: `mode` is `openplay`, `penalty` or `freekick`; `distanceM` (metres) is optional and sent as `null` when absent.
- `expected.zone` (optional): `TL TC TR ML MC MR BL BC BR` (as seen on screen from the shooter's side) or `miss_high`, `miss_left`, `miss_right`.
- `expected.contactTime` / `expected.arrivalTime` (optional): hand-marked clip times in seconds (contact, and the ball reaching the goal line). `toleranceSec` defaults to 0.1.
- Pass rule: an ok run passes when the zone matches (when given) and both model times (`contactTime` / `arrivalTime`, "m:ss.s") are within `toleranceSec` of the hand-marked times (when given); an unreadable time fails that check. The clip passes when the majority status matches and more than half of the ok runs pass.
- The report has a "Zone (expected / got)" column (got = most common zone over ok runs) and a "Timing error (contact / arrival)" column (median absolute error over ok runs, in seconds). The JSON report also keeps the median model times (`contactSec`, `arrivalSec`), which `scripts/spike/ball-track/compare.ts` reads.
- Run one with `npm run eval -- --only shot-openplay-11m-tl`.
