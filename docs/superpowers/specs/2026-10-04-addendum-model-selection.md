# Spec addendum: model selection for technique analysis

Oct 4, 2026 · Konrad · Status: approved
Amends: `docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md` (Analysis engine, Testing)

## Scope and timing

**Do not change phase 1.** Nothing in the phase 1 plan is affected; finish it as written. This addendum is an input to the phase 2 plan (engine, `/api/analyze`, `npm run eval`).

## Decisions

1. **Video analysis stays on Gemini.** The engine needs native video input with controllable sampling (fps). Claude models take text and images, not video, so Claude is not used for technique, shot or sequence analysis.
2. **Claude stays for coaching chat and diagrams** via `/api/chat` (text only).
3. **The main-analysis model is chosen by the eval set, not assumed.** Candidates:

| Config | Model ID | Video processing | Notes |
| --- | --- | --- | --- |
| A | `gemini-3.8-flash` | Fixed fps (existing table) | Stable release; Google's recommended model for new projects; cheapest of the three |
| B | `gemini-3.8-flash` | Agentic video understanding | Model navigates the timeline itself; claims better sub-second moment finding and counting |
| C | `gemini-3.1-pro-preview` | Fixed fps (existing table) | Preview status: may change or be retired; needs a stable fallback if chosen |

4. **Pre-checks** (slow-motion, wrong technique, pro scoring) move to `gemini-3.5-flash-lite`, also confirmed by the eval set (pre-check accuracy on the wrong-technique and slow-motion clips).
5. **Selection rule:** highest eval pass rate wins; ties go to the cheaper config; a preview model only wins if it beats both Flash configs by a clear margin (at least 2 more clips passing).

## Requirements for the phase 2 plan

- **Engine config:** model ID and video-processing mode (`"fixedFps" | "agentic"`) are config values in `lib/engine/config/`, each with a review date. Switching config must not require code changes elsewhere.
- **Agentic mode:** when `agentic` is selected, the fixed fps table is not applied. Keep both code paths behind the same `runAnalysis` interface.
- **Eval runner options:** `npm run eval -- --model <id> --video <fixedFps|agentic>`, plus `--compare` to run configs A, B and C in one go.
- **Eval report per config:** pass/fail per clip, median score vs. old-app baseline, contact timestamp found (where the clip manifest records one), refilm and wrong-technique accuracy, total tokens and estimated cost per analysis.
- **Optional manifest field:** `expected.contactAt` (seconds) for clips where ball contact is clear, so moment-finding accuracy can be measured. Add it to `ClipManifestSchema` as optional during phase 2; existing manifests stay valid.
- **Record the decision:** after the comparison, write the chosen config and the eval results into an ADR at `docs/decisions/0001-analysis-model.md`.

## Cautions

- Published benchmarks for these models are on images or long-form video, not 5–20 second sports clips. Treat them as hints only.
- Agentic video understanding is available on Flash-tier models only.
- Re-check model IDs and availability on Google's model page when phase 2 starts; they change often.
