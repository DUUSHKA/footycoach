# FootyCoach

AI soccer-coaching web app: a player films a technique, uploads it, and gets a scored biomechanical analysis plus a comparison to professional players. Single user for now, run locally and reached from a phone via a fixed ngrok domain.

This is a from-scratch rewrite of an earlier version. The old app is not in this repo; `old/` is gitignored, and the few scripts and tests that need it are skipped without it.

## Docs
- Design spec: `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md`
- Spec addendum (model selection, input to phase 2): `docs/superpowers/specs/2026-10-04-addendum-model-selection.md`
- Phase plans (all executed; code comments cite their rulings): `docs/superpowers/plans/`
- Decision records: `docs/decisions/`

## Stack
Next.js 16.1.x (App Router), React 19, TypeScript strict, Zod, idb (IndexedDB), Vitest + jsdom + Testing Library, CSS Modules. Node 20+. Developed on Windows / PowerShell.

## Where things live
- `content/` — techniques, players, pros, drills as validated typed data. Schemas in `content/schema.ts`.
- `lib/store/` — the only code that touches IndexedDB. Screens use hooks.
- `lib/measure/` (phase 2) — browser-side pose, ball and goal measurement.
- `lib/engine/` (phase 2) — server-side analysis pipeline; all prompts and model calls.
- `components/ui/` — shared components built on `styles/tokens.css`.
- `scripts/` — migration and checks. `eval/` — eval clips and manifests.

## Rules
- TDD: failing test first, then code. `npm test` and `npm run build` must pass before every commit.
- No inline `style` props (except CSS custom properties) and no hex colours in `components/` or `app/`. Use tokens.
- Prompts, API keys and model calls stay on the server. Never send prompts to the browser.
- Model strings live in one config file with a review date.
- Every stored record has `userId: "local"` and `schemaVersion`.
- Old pro ids (e.g. `messi_curl`) never change.
- Content changes must pass `npm run check-content` (runs in `prebuild`).
- Keep files small and single-purpose. If a file passes ~300 lines, split it.
- UI copy: sentence case, no exclamation marks.

## Commands
- `npm run dev` — dev server on :3000 (pair with ngrok on the fixed domain)
- `npm test` — unit tests
- `npm run build` — runs content and style checks, then builds
