# Eval clips

Each filmed clip lives in its own folder under `eval/clips/<name>/`.

1. Create the folder. The folder name must equal the `name` in `manifest.json`.
2. Put the video in as `clip.mp4`. It is gitignored, so only the manifest is committed.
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
