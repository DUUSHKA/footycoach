# Start here (instructions for Claude Code)

You are starting the FootyCoach rewrite. Read this file, then `CLAUDE.md`, then the spec and plan below.

- Spec: `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md`
- Plan to execute now: `docs/superpowers/plans/2026-10-04-phase1-foundations.md`

## Before writing any code

1. Check the folder layout. This folder should contain `old/` (the previous app, read-only). If `old/` is missing, stop and ask Konrad to copy the old project in as `old/` (without `node_modules`, `.next`, `.env.local`).
2. Add `old/` and `eval/clips/**/*.mp4` to `.gitignore`. Initialise git if needed and commit these docs as the first commit.
3. Check that the superpowers skills are available (`superpowers:subagent-driven-development`). If not, stop and ask Konrad to run `/plugin install superpowers@claude-plugins-official` and restart the session.
4. Confirm `old/app/data/pros.ts`, `old/app/data/categories.ts` and `old/app/lib/storage.ts` exist. If paths differ, find the equivalents and note them before Task 4.

## Then

Execute the phase 1 plan task by task using `superpowers:subagent-driven-development`.

- Scaffold the Next.js app into the current directory, not a `footycoach` subfolder. Keep `old/` and `docs/` in place.
- Pause and tell Konrad when you reach these manual steps: Task 3 steps 5–6 (filming eval clips and recording old-app results) and Task 10 step 1 (exporting old-app history from his phone). Continue with tasks that do not depend on them while waiting, where the plan allows.
- Do not start phase 2. When phase 1 is done, summarise what was built, the test results, and the `check-content` warning report.
