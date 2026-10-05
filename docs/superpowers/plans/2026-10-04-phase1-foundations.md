# FootyCoach rewrite — phase 1 implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new FootyCoach app skeleton with validated content, design tokens and core components, browser storage with video retention and backup, and a working profile screen, plus the old app's eval baseline.

**Architecture:** Fresh Next.js App Router project. Content lives in `content/` as typed data checked by Zod and `check-content`. Persistence goes through one `Store` in `lib/store/` on IndexedDB. UI uses CSS Modules over a single token file. No analysis code in this phase; that is phase 2.

**Tech stack:** Next.js 16.1.x, React 19, TypeScript strict, Zod, idb, Vitest, jsdom, @testing-library/react, fake-indexeddb, tsx.

**Spec:** `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md`

**Old project:** referenced below as `old/` (read-only copy of the previous repo).

## Global constraints

- TypeScript `strict: true`; `npm run build` and `npm test` pass at every commit.
- Node 20+. Next.js 16.1.x with the React version it requires (19.x).
- No inline `style` props and no hex colours in `components/` or `app/`; all colour, spacing, radius and type come from `styles/tokens.css`.
- Every stored record carries `userId: "local"` and `schemaVersion: 1`.
- Old pro ids (for example `messi_curl`) are preserved unchanged.
- Video cap: `VIDEO_CAP_BYTES = 1_000_000_000`.
- Cue overlap warning threshold: `0.20`; minimum pros per technique warning: `3`.
- Content counts after migration: 103 techniques, 613 pros, 97 drills, 8 categories.
- UI copy: sentence case, no exclamation marks.

## Review focus

1. **Video save hits the browser quota** (`QuotaExceededError`): evict oldest unpinned clips and retry; if it still fails, return a typed error, never throw into the UI. Test in Task 9.
2. **Importing a malformed or wrong-version backup:** reject with a readable message and write nothing (single transaction). Test in Task 10.
3. **Gender filter leaves a technique with no pros:** return all pros with `fallback: true`. Test in Task 6.
4. **Same player spelled differently** (`N'Golo` vs `N Golo`, accents): merges into one player. Test in Task 4.
5. **Component styling drifts off tokens:** a check script fails on inline styles or hex colours. Test in Task 7.

## File structure

```text
./
├── app/
│   ├── layout.tsx            root layout, imports tokens + font
│   ├── page.tsx              placeholder home linking to /profile
│   └── profile/              profile screen (Task 11)
├── components/ui/            Button, Card, Section, ScoreDisplay, PhaseBar (+ .module.css)
├── styles/tokens.css         all design tokens, light + dark
├── content/
│   ├── schema.ts             Zod schemas + inferred types
│   ├── players.ts            player registry (generated)
│   ├── techniques/<cat>.ts   8 files, one per category (generated)
│   ├── pros/<cat>.ts         8 files, pros grouped by category (generated)
│   ├── drills.ts             (generated)
│   ├── checks.ts             content checks
│   ├── index.ts              server access: getTechnique, getPros, getPlayer
│   └── client.ts             client index + per-category loader
├── lib/store/
│   ├── types.ts  db.ts  store.ts  videos.ts  backup.ts  hooks.ts
├── scripts/
│   ├── migrate-content.ts    one-time old → new conversion
│   ├── migrate/normalize.ts
│   ├── check-content.ts      runs in prebuild
│   └── check-styles.ts       runs in prebuild
├── eval/
│   ├── manifest.schema.ts
│   └── clips/<name>/         clip.mp4 (gitignored) + manifest.json
├── old-app-patch/exportLegacy.ts
└── tests/                    mirrors the folders above
```

Generated content files are committed and edited by hand after migration; the script is not rerun.

---

### Task 1: Scaffold the project

**Files:** Create the Next.js app in the current directory, `vitest.config.ts`, `tests/setup.ts`, `tests/app/home.test.tsx`. Modify `package.json` scripts.

**Interfaces:** Produces `npm test` (Vitest, jsdom), `npm run build`, and a `prebuild` script later tasks append to.

- [ ] **Step 1:** Scaffold with `create-next-app@16` (TypeScript, App Router, ESLint, no Tailwind, no `src/`, import alias `@/*`) into the current directory, keeping `old/` and `docs/`. Confirm `"strict": true` in `tsconfig.json`.
- [ ] **Step 2:** Install dev deps `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom fake-indexeddb tsx`; deps `zod idb server-only`. Exclude `old/` from `tsconfig.json`, ESLint and Vitest.
- [ ] **Step 3: Write the failing test** `tests/app/home.test.tsx`:

```tsx
it("renders the app name and a profile link", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { name: "FootyCoach" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
});
```

- [ ] **Step 4:** Run `npm test`. Expected: FAIL.
- [ ] **Step 5:** Replace `app/page.tsx` with a heading "FootyCoach" and a `next/link` to `/profile`. Delete the template CSS.
- [ ] **Step 6:** Run `npm test` and `npm run build`. Expected: both pass.
- [ ] **Step 7:** Commit: `chore: scaffold Next.js app with Vitest`.

### Task 2: Content schemas

**Files:** Create `content/schema.ts`, `tests/content/schema.test.ts`.

**Interfaces — Produces** (exported Zod schemas, types via `z.infer`):

```ts
CategoryId = "shooting" | "dribbling" | "passing" | "first_touch" | "defending" | "physical" | "freestyle" | "set_pieces"
Level = "beginner" | "intermediate" | "advanced" | "semi_pro" | "professional" | "elite"
Gender = "m" | "f"
Player { id: string /^[a-z0-9-]+$/; name: string; short: string; gender: Gender }
Mechanics { bodyLean; hipRotation; armPosition; headPosition: string (non-empty) }
Pro { id; playerId; techniqueId; emoji; style; color /^#[0-9a-fA-F]{6}$/; description; cues: string[6]; mechanics: Mechanics }
Technique { id; name; emoji; alias?; category: CategoryId; difficulty; phases: Phase[] (min 1); checklist: string[] (min 1); filmingTips: string[] (min 1) }
Drill { id /^[a-z0-9-]+$/; legacyKey: string /^[a-z_]+:\d+$/; name; techniqueIds: string[] (min 1) }
```

`legacyKey` is the old app's drill-completion key, `"<old category key>:<index in DRILL_LIBRARY[category]>"` (for example `shooting:0`). Old drills have no id, so Task 4 generates one; `legacyKey` is how Task 10 maps old completions.

- [ ] **Step 1:** Read `old/app/data/categories.ts`. For `Technique`, `Phase` and `Drill`, add every field the old data carries, keeping old names, except drill `skillIds` becomes `techniqueIds`.
- [ ] **Step 2: Write the failing tests:** `ProSchema` accepts a valid pro; rejects 5 cues; rejects colour `"green"`; rejects a missing mechanics field. `TechniqueSchema` rejects `phases: []`. `PlayerSchema` rejects id `"Lionel Messi"`.
- [ ] **Step 3:** Run `npx vitest tests/content/schema.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement the schemas.
- [ ] **Step 5:** Run the tests. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(content): add content schemas`.

### Task 3: Eval manifests and old-app baseline

**Files:** Create `eval/manifest.schema.ts`, `tests/eval/manifest.test.ts`, `eval/clips/<name>/manifest.json` (12). `eval/clips/**/*.mp4` is gitignored.

**Interfaces — Produces:**

```ts
type EvalStatus = "ok" | "refilm" | "wrongTechnique";
interface ClipManifest {
  name: string; techniqueId: string; level: Level; mode: "single" | "consistency";
  case: "clean" | "fault" | "wrong_technique" | "poor_filming" | "slow_motion" | "consistency";
  expected: { status: EvalStatus; scoreRange?: [number, number]; mustMention?: string[]; reps?: number; slowMotion?: boolean };
  baseline?: { runs: { status: EvalStatus; score?: number }[]; recordedAt: string };
}
```

- [ ] **Step 1: Write the failing tests:** a `clean` manifest without `scoreRange` is rejected; a `fault` manifest without `mustMention` is rejected; a `consistency` manifest without `reps` is rejected; a `scoreRange` with min above max is rejected.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement `ClipManifestSchema` with Zod refinements.
- [ ] **Step 4:** Run the tests. Expected: PASS. Commit: `feat(eval): add clip manifest schema`.
- [ ] **Step 5 (manual, Konrad — pause and ask):** Film 12 clips: 3 clean, 3 known fault, 2 wrong technique, 2 poor filming, 1 slow motion, 1 consistency set of 4 reps. Write each manifest.
- [ ] **Step 6 (manual, Konrad):** Run each clip through the old app 3 times. Record status and score in `baseline.runs`, with `recordedAt`.
- [ ] **Step 7:** Add a test that parses every `eval/clips/*/manifest.json`. Run. Expected: PASS.
- [ ] **Step 8:** Commit: `feat(eval): add clip manifests and old-app baseline`.

### Task 4: Content migration

**Files:** Create `scripts/migrate-content.ts`, `scripts/migrate/normalize.ts`, `tests/scripts/migrate.test.ts`. Generates `content/players.ts`, `content/techniques/*.ts`, `content/pros/*.ts`, `content/drills.ts`.

**Interfaces:**
- Consumes: Task 2 schemas; `old/app/data/pros.ts`, `old/app/data/categories.ts`.
- Produces: `normalizeName(name: string): string`; `migrate(old: OldContent): { players: Player[]; pros: Pro[]; techniques: Technique[]; drills: Drill[] }`; generated files, each `export const <name> = [...] satisfies <Type>[]`.

Rules the tests pin:
- **Merge key:** `normalizeName` = NFD, strip diacritics, drop every non-alphanumeric character, lowercase. `"N'Golo Kanté"` and `"N Golo Kante"` both give `"ngolokante"`.
- **Player id:** slug of the most frequent spelling (ties: first in file order), apostrophes removed, other non-alphanumeric runs turned into `-`. `"Lionel Messi"` → `lionel-messi`.
- **Short name:** most frequent `short`. If two players share one, both become `"<first initial>. <short>"` (`"M. Caicedo"`, `"L. Caicedo"`).
- **Gender:** `"f"` when the old id starts with `f_`, else `"m"`.
- **Pro:** keeps old `id`; `techniqueId` = its old `PROS` key; old `img` becomes `emoji`.
- **Category:** from the technique's old category meta, mapped to `CategoryId`.
- **Drill id:** slug of the drill name (lowercase, apostrophes removed, other non-alphanumeric runs turned into `-`, trimmed). Repeated slugs get `-2`, `-3` in file order. `legacyKey` = `"<old category key>:<index>"`, using the old key exactly as it appears in `DRILL_LIBRARY` (not the mapped `CategoryId`).

- [ ] **Step 1: Write the failing tests:** the two Kanté spellings merge into one player; Caicedo shorts disambiguate; an `f_` id gives `gender: "f"`; drill ids are unique and slugged, two drills with the same name get `<slug>` and `<slug>-2`, and the first shooting drill has `legacyKey: "shooting:0"`; on the real old data, counts are 103 techniques, 613 pros, 97 drills; the set of pro ids equals the old set exactly; every output item parses with its schema.
- [ ] **Step 2:** Run `npx vitest tests/scripts/migrate.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `normalizeName` and `migrate` as pure functions; the CLI wrapper writes the files.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Run `npx tsx scripts/migrate-content.ts`, then `npx tsc --noEmit`. Expected: files generated, no type errors.
- [ ] **Step 6:** Commit: `feat(content): migrate old content into new model`.

### Task 5: check-content

**Files:** Create `content/checks.ts`, `scripts/check-content.ts`, `tests/content/checks.test.ts`. Modify `package.json`: add `"check-content": "tsx scripts/check-content.ts"` and run it in `prebuild`.

**Interfaces — Produces:**

```ts
interface Issue { code: string; message: string; ids: string[] }
interface ContentBundle { players: Player[]; pros: Pro[]; techniques: Technique[]; drills: Drill[] }
checkContent(c: ContentBundle): { errors: Issue[]; warnings: Issue[] }
cueOverlap(pros: Pro[]): number   // mean pairwise Jaccard; 0 when fewer than 2 pros
```

Error codes: `schema`, `duplicate_id`, `missing_technique`, `missing_player`, `technique_no_pros`, `duplicate_player_in_technique`. Warning codes: `cue_overlap` (above 0.20), `repeated_cue` (identical cue text on 3+ pros), `few_pros` (under 3), `no_female_pros`.

`cueOverlap` word sets: join a pro's six cues, lowercase, take `[a-z]+` runs, drop words of 2 letters or fewer and this stop list: `the and for with not from into that this than then their them its you your are`.

- [ ] **Step 1: Write the failing tests** on small fixtures, one per error and warning code. On the real content: `errors` is empty; `cue_overlap` warnings include `drop_step`; `few_pros` includes `pancake`; `no_female_pros` has 19 entries.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. The CLI prints issues grouped by code and exits 1 when `errors` is non-empty.
- [ ] **Step 4:** Run the tests, then `npm run build`. Expected: PASS; build prints warnings and succeeds.
- [ ] **Step 5:** Commit: `feat(content): add content checks to prebuild`.

### Task 6: Content access

**Files:** Create `content/index.ts`, `content/client.ts`, `tests/content/index.test.ts`.

**Interfaces — Produces:**

```ts
// content/index.ts (starts with import "server-only")
getTechnique(id: string): Technique | undefined
getPlayer(id: string): Player | undefined
getPros(techniqueId: string, pref: "all" | "female" | "male"): { pros: Pro[]; fallback: boolean }
// content/client.ts
type TechniqueSummary = Pick<Technique, "id" | "name" | "emoji" | "category" | "difficulty">
techniqueIndex: TechniqueSummary[]
loadProsForCategory(cat: CategoryId): Promise<{ pros: Pro[]; players: Player[] }>  // dynamic import
```

- [ ] **Step 1: Write the failing tests:** `getPros("inside_foot_curl", "female")` returns only female players with `fallback: false`; `"male"` excludes them; for a technique whose pros are all male, `"female"` returns all pros with `fallback: true`; `techniqueIndex` has 103 entries; `content/client.ts` has no static import of `./pros`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Gender comes from the player record, never the id prefix. (Tests mock `server-only`.)
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(content): add content access with gender fallback`.

### Task 7: Design tokens, core components, style check

**Files:** Create `styles/tokens.css`, `components/ui/{Button,Card,Section,ScoreDisplay,PhaseBar}.tsx` with matching `.module.css`, `scripts/check-styles.ts`, `tests/components/*.test.tsx`, `tests/scripts/check-styles.test.ts`. Modify `app/layout.tsx` (import tokens, load Inter via `next/font` with a system fallback), `prebuild`.

**Tokens** (light values; dark under `@media (prefers-color-scheme: dark)`): `--color-bg`, `--color-surface`, `--color-border`, `--color-text`, `--color-text-secondary`, `--color-text-muted`, `--color-accent` (pitch green, `#1F7A4D` light / `#4ADE80` dark), `--color-on-accent`, `--color-warning`, `--color-danger`; `--space-half: 4px`, `--space-1: 8px` through `--space-6: 48px` in 8 px steps; `--radius-sm: 8px`, `--radius-md: 12px`, `--radius-lg: 16px`; `--text-xs: 12px`, `--text-sm: 14px`, `--text-md: 16px`, `--text-lg: 20px`, `--text-xl: 28px`, `--text-display: 48px`; `--font-sans`. Numbers use `font-variant-numeric: tabular-nums`.

**Interfaces — Produces:**

```ts
Button({ variant?: "primary" | "secondary" | "ghost"; href?: string; type?: "button" | "submit"; onClick?: () => void; children })
Card({ children })
Section({ title: string; meta?: string; defaultOpen?: boolean; children })   // button with aria-expanded
ScoreDisplay({ score: number; label?: string; delta?: number; confidence?: number })
PhaseBar({ name: string; score: number })   // clamps to 0–100
findStyleViolations(files: { path: string; text: string }[]): { path: string; line: number; rule: "inline-style" | "hex-colour" }[]
```

The only allowed `style` prop sets CSS custom properties (`style={{ "--value": "72%" }}`), which `PhaseBar` uses for its fill width.

- [ ] **Step 1: Write the failing tests:** `Section` is collapsed by default and shows children after clicking its title, with `aria-expanded` toggling; `ScoreDisplay` renders `72` for `71.6`, `+6` for `delta: 6`, `-3` for `delta: -3`, and `84% confidence`; `PhaseBar` clamps `130` to `100` and `-5` to `0`; `findStyleViolations` flags `style={{ color: "red" }}` and `#fff` in a `.module.css`, and allows `style={{ "--value": "40%" }}`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement tokens, components and the check. `check-styles` scans `components/` and `app/` (`.tsx`, `.module.css`), skips `styles/tokens.css`, exits 1 on any violation; append it to `prebuild`.
- [ ] **Step 4:** Run the tests and `npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(ui): add design tokens, core components and style check`.

### Task 8: Store core

**Files:** Create `lib/store/{types,db,store,hooks}.ts`, `tests/store/store.test.ts` (imports `fake-indexeddb/auto`).

**Interfaces — Produces:**

```ts
type Mode = "single" | "consistency" | "sequence" | "shot";
interface BaseRecord { id: string; userId: "local"; schemaVersion: 1 }
interface AnalysisRecord extends BaseRecord { mode: Mode; techniqueId: string; level: Level; result: unknown; videoId?: string; legacy?: true; createdAt: string }
interface VideoRecord extends BaseRecord { blob: Blob; bytes: number; durationSec: number; pinned: boolean; createdAt: string }
interface Profile extends BaseRecord { name: string; age?: number; heightCm?: number; weightKg?: number; foot: "left" | "right" | "both"; level: Level; position?: string; units: "metric" | "imperial"; proGender: "all" | "female" | "male" }
interface DrillCompletion extends BaseRecord { drillId: string; completedAt: string }
interface BadgeRecord extends BaseRecord { badgeId: string; earnedAt: string }
interface CrashEntry extends BaseRecord { at: string; context: string; message: string }

openDb(name?: string): Promise<IDBPDatabase<FootyDB>>   // default "footycoach", version 1
createStore(db): Store
getStore(): Promise<Store>                                // app singleton
Store.analyses: { put(r: Omit<AnalysisRecord, keyof BaseRecord | "createdAt">): Promise<AnalysisRecord>; get(id): Promise<AnalysisRecord | undefined>; list(opts?: { techniqueId?: string }): Promise<AnalysisRecord[]> }
Store.profile: { get(): Promise<Profile | undefined>; set(p: Omit<Profile, keyof BaseRecord>): Promise<Profile> }   // id "profile"
Store.drills: { complete(drillId: string): Promise<void>; list(): Promise<DrillCompletion[]> }
Store.badges: { award(badgeId: string): Promise<void>; list(): Promise<BadgeRecord[]> }
Store.crashLog: { add(context: string, message: string): Promise<void>; list(): Promise<CrashEntry[]> }
useProfile(): { profile?: Profile; loading: boolean; save(p): Promise<void> }
useHistory(techniqueId?: string): { items: AnalysisRecord[]; loading: boolean }
useStorageUsage(): { bytes: number; count: number; loading: boolean }   // wired to Videos.usage in Task 9
```

Heights and weights are stored metric; `units` only affects display.

- [ ] **Step 1: Write the failing tests:** `put` fills `id`, `userId: "local"`, `schemaVersion: 1`, `createdAt`; `list` returns newest first and filters by technique; `profile.set` then `get` round-trips; awarding the same badge twice stores one; the crash log keeps the newest 200 entries.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement with `idb`. Object stores: `analyses` (indexes `techniqueId`, `createdAt`), `videos` (index `createdAt`), `profile`, `drills`, `badges`, `crashLog`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(store): add IndexedDB store and hooks`.

### Task 9: Video storage

**Files:** Create `lib/store/videos.ts`, `tests/store/videos.test.ts`. Modify `lib/store/store.ts` to expose `Store.videos`; wire `useStorageUsage`.

**Interfaces — Produces:**

```ts
VIDEO_CAP_BYTES = 1_000_000_000
createVideos(db, opts?: { capBytes?: number; write?: (r: VideoRecord) => Promise<void> }): Videos   // write injectable for tests
Videos.save(blob: Blob, meta: { durationSec: number }): Promise<{ ok: true; id: string } | { ok: false; reason: "quota" }>
Videos.get(id: string): Promise<Blob | undefined>
Videos.setPinned(id: string, pinned: boolean): Promise<void>
Videos.usage(): Promise<{ bytes: number; count: number }>
Videos.evict(capBytes?: number): Promise<string[]>   // oldest unpinned first until total ≤ cap; returns removed ids
requestPersistence(): Promise<boolean>              // navigator.storage?.persist?.() ?? false
```

`save` writes the clip, then calls `evict` without removing the clip just saved. On `QuotaExceededError` it evicts the single oldest unpinned clip and retries, repeating until the write succeeds or nothing unpinned is left, then returns `{ ok: false, reason: "quota" }`. Evicting a clip leaves its analysis in place; its `videoId` then resolves to `undefined`.

- [ ] **Step 1: Write the failing tests:** with `capBytes: 300` and three 100-byte clips, saving a fourth evicts the oldest; a pinned oldest clip is skipped and the next oldest goes; an injected `write` that throws `QuotaExceededError` once succeeds after one eviction; a `write` that always throws with only pinned clips returns `{ ok: false, reason: "quota" }` without throwing; an analysis whose clip was evicted is still listed.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(store): add video storage with eviction and pinning`.

### Task 10: Backup, restore and old-app import

**Files:** Create `lib/store/backup.ts`, `tests/store/backup.test.ts`, `tests/fixtures/legacy-export.json`, `old-app-patch/exportLegacy.ts`.

**Interfaces — Produces:**

```ts
interface ExportFile { app: "footycoach"; formatVersion: 1; exportedAt: string; profile?: Profile; analyses: AnalysisRecord[]; drills: DrillCompletion[]; badges: BadgeRecord[] }
type ImportResult = { ok: true; added: { analyses: number; drills: number; badges: number; profile: boolean } } | { ok: false; message: string }
exportAll(store: Store): Promise<ExportFile>
importAll(store: Store, file: unknown): Promise<ImportResult>
importLegacy(store: Store, dump: Record<string, string>): Promise<ImportResult>
isLegacyDump(file: unknown): boolean   // object whose keys all start with "footycoach_"
```

Videos are not part of backups. Import validates the whole file with Zod first, then writes every store in one readwrite transaction; records whose `id` already exists are skipped. Imported legacy analyses get `legacy: true` and keep the old result object as `result`; the crash log is not imported.

Legacy sources (keys in `old/app/lib/storage.ts`):
- `footycoach_gemini_v1` (`SkillHistory`, keyed by technique id): one analysis per entry, mode `"single"`.
- `footycoach_shots_v1` (`ShotHistoryEntry[]`): one analysis per entry, mode `"shot"`, `techniqueId: "shot"`, keeping the entry's `id` and `date` as `createdAt`.
- `footycoach_drills_v1` (`Record<"<category>:<index>", timestampMs>`): mapped to `DrillCompletion` through the drill's `legacyKey`; unknown keys are skipped and counted in the result.
- `footycoach_profile_v1`: the profile.
- Badges: the old app never stored badges; it recomputed them from history. After a legacy import, `deriveBadges(analyses)` recomputes the old `META_BADGES` rules (best score per technique; Gold ≥ 75, Elite ≥ 90; old category `firsttouch` is `first_touch`) and awards each earned badge with `earnedAt` = import time.

Add to the produced interfaces: `deriveBadges(analyses: AnalysisRecord[]): string[]` (badge ids), and `added.skipped: number` on legacy imports.

- [ ] **Step 1 (manual, Konrad — pause and ask):** Write `old-app-patch/exportLegacy.ts`: a function that downloads every `footycoach_*` localStorage key as one JSON object. Konrad adds it to the old app, runs it on his phone (fixed ngrok domain) and provides the file; save a trimmed copy as `tests/fixtures/legacy-export.json`.
- [ ] **Step 2:** Read `old/app/lib/storage.ts` and `old/app/lib/types.ts` and write the field mapping for history, shot history, profile and completed drills as a comment at the top of `backup.ts`.
- [ ] **Step 3: Write the failing tests:** export then import into an empty database reproduces every record; a legacy shot history entry becomes a `"shot"` analysis with `legacy: true`; a legacy drill key `shooting:0` becomes a completion of the drill with that `legacyKey`, and an unknown key is skipped; `deriveBadges` returns `"finisher"` for three shooting techniques at 75+ and nothing for an empty history; `formatVersion: 2` returns `ok: false` with message `This backup is from a newer version of FootyCoach.` and writes nothing; one malformed analysis in the middle returns `ok: false` and writes nothing; importing the same file twice adds zero the second time; the legacy fixture maps the profile level and the expected number of sessions with `legacy: true`; `isLegacyDump` is true for the fixture and false for an `ExportFile`.
- [ ] **Step 4:** Run the tests. Expected: FAIL.
- [ ] **Step 5:** Implement.
- [ ] **Step 6:** Run the tests. Expected: PASS.
- [ ] **Step 7:** Commit: `feat(store): add backup, restore and legacy import`.

### Task 11: Profile screen

**Files:** Create `app/profile/page.tsx`, `app/profile/ProfileForm.tsx`, `app/profile/StoragePanel.tsx` (+ `.module.css`), `tests/app/profile.test.tsx`.

**Interfaces:** Consumes `useProfile`, `useStorageUsage`, `getStore`, `requestPersistence`, `exportAll`, `importAll`, `importLegacy`, `isLegacyDump`, and the Task 7 components.

Screen, top to bottom: the profile form (name, age, height, weight, foot, level, position, units, pro references: All, Men, Women) with one primary **Save** button; then a Storage card showing `<n> MB of 1,000 MB used by videos`, an **Export backup** button (downloads `footycoach-backup-YYYY-MM-DD.json`), and an **Import backup** file input that accepts either format and shows the result. Helper copy under the card: `Videos aren't included in backups.` The page calls `requestPersistence()` once on mount.

- [ ] **Step 1: Write the failing tests:** a saved profile pre-fills the form; changing level and saving persists it; importing an invalid file shows `That file isn't a FootyCoach backup.`; usage renders `250 MB of 1,000 MB used by videos` for 250,000,000 bytes; a height entered in imperial units is stored in cm.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement with the Task 7 components only.
- [ ] **Step 4:** Run the tests and `npm run build`. Expected: PASS.
- [ ] **Step 5 (manual, Konrad):** `npm run dev` plus ngrok on the fixed domain. On the phone: save a profile, reload, confirm it persists; export; import the legacy file; confirm the history count.
- [ ] **Step 6:** Commit: `feat(profile): add profile screen with storage and backup`.

---

## Not in this plan

Phase 2 gets its own plan: the measurement layer, the engine and `/api/analyze`, `VideoPlayer` with markers, the results screen, and `npm run eval` against the Task 3 baseline.
