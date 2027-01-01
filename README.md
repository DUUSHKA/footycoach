# FootyCoach

An AI soccer-coaching web app. Film a technique on your phone and get a scored breakdown, the one thing to fix first, a drill for it, and a comparison with a professional player.

Built with Next.js 16, React 19, TypeScript, Zod, Gemini (video analysis), MediaPipe (pose tracking) and Claude (coach chat).

| Train | Result | Progress | Shot analyser |
| --- | --- | --- | --- |
| ![Technique list with best scores](docs/images/home.png) | ![A result with score, change and first fix](docs/images/result.png) | ![Score table by technique](docs/images/progress.png) | ![Shot placement grid and speed](docs/images/shot.png) |

*Screenshots use the made-up data in [`examples/sample-data.json`](examples/sample-data.json), not real analyses.*

## What it does

| Mode | You film | You get |
| --- | --- | --- |
| Single rep | One rep of a chosen technique | Score, phase scores, timestamped fixes and the closest pro |
| Consistency | Several reps in a row | A score per rep, and what changes between reps |
| Sequence | Several moves back to back | Each move identified and scored, plus the transitions |
| Shot | One shot at an empty goal | Placement, estimated speed and a simulated keeper's chance of saving it |

There is also a coach chat about your result, a drill library with a weekly plan, progress tracking, badges and share cards. The content library has 103 techniques in 8 categories, 613 technique-specific pro entries and 96 drills.

## How it works

```mermaid
flowchart LR
  subgraph Browser
    A[Clip] --> B[MediaPipe pose measurements]
    S[("IndexedDB: history and clips")]
  end
  subgraph Server["Next.js server"]
    U["/api/upload"]
    P[Pre-checks in parallel]
    M[Main analysis]
    V["Zod validation, level calibration, confidence gate"]
    C["/api/chat"]
  end
  A --> U --> G[Gemini File API]
  B --> P --> M --> V --> S
  P -.-> L[Gemini Flash-Lite]
  M -.-> F[Gemini Flash]
  C -.-> K[Claude, or Gemini as fallback]
```

1. The browser uploads the clip and measures joint angles from sampled frames. If tracking fails, the analysis carries on without the measurements.
2. A cheaper model runs up to three pre-checks in parallel: slow motion, wrong technique and pro similarity. A failed pre-check counts as "no signal" and doesn't stop the analysis.
3. The main model gets the video, the measurements, and a prompt built from the technique's phases and checklist.
4. The response must match a Zod schema. Invalid output is retried once, and truncated output is retried with a larger token budget.
5. The result is adjusted for the player's level. If confidence is below 50, the app asks for a refilm and gives filming tips.

All four modes share one pipeline ([`lib/engine/run.ts`](lib/engine/run.ts)); each is a config in [`lib/engine/modes.ts`](lib/engine/modes.ts). Prompts and API keys stay on the server.

## Engineering notes

- **Schema limits.** Constraining `techniqueId` to an enum of about 100 values made Gemini reject every live sequence request with a 400. The API schema now asks for a plain string, and Zod still rejects unknown ids when the response is parsed.
- **One model can't reject a clip alone.** The wrong-technique pre-check misfired on a correct side-on clip. A clip is now rejected only when the main analysis agrees.
- **Models are config, with a selection rule written in advance.** [The rule](docs/superpowers/specs/2026-10-04-addendum-model-selection.md): best eval pass rate wins, ties go to the cheaper setup, and a preview model must win by at least two clips. The eval runner supports the comparison, but no comparison result is saved yet, so Gemini Flash is the default rather than a proven winner.
- **Content is validated data.** Every build checks for duplicate ids, broken references and missing fields.

## Eval results

One live run is saved in [`eval/runs`](eval/runs): 11 clips, 3 runs each, on `gemini-3.8-flash`.

| Measure | Result |
| --- | --- |
| Clips that met their expected status and score range | 11 of 11 |
| Median scores | 63–71 |
| Cost per analysis | About $0.013 at October 2026 prices |

This is an early check, not proof of accuracy. All 11 clips show the same technique (inside foot curl) and were expected to pass, and their score range (50–85) is wide and provisional. Faulty reps, wrong techniques, poor filming and the other three modes have no saved eval results yet.

## Run it

You need Node 20.12 or newer.

```
npm install
```

Copy `.env.example` to `.env.local` and add your `GEMINI_API_KEY`. `ANTHROPIC_API_KEY` is optional: coach chat and diagrams use Claude when it is set and Gemini otherwise.

```
npm run dev
```

Open http://localhost:3000.

**No API key?** You can still look around. Go to Profile, import `examples/sample-data.json`, then open Train or Progress. New analyses and chat need a key.

```
npm test          # unit and component tests
npm run build     # content and style checks, then a production build
npm run eval      # live evals: needs your own clips and costs money (see eval/README.md)
```

### Use it from a phone

**The app has no login or rate limiting, and its API routes spend your API credits. Don't expose it without access protection.** With ngrok, for example:

```
ngrok http --url=<your-domain> 3000 --oauth google --oauth-allow-email <you>
```

## Privacy

History and clips are stored in your browser. Each clip you analyse is uploaded to Google's Gemini File API. Your profile and results go into the prompts sent to Gemini and, if you use the chat, to whichever provider answers it. The technique comparison diagram also sends one still frame from the clip to that provider. Only film people who are happy with that.

## Status and limits

- It is built for one user on a local machine: no accounts, hosting or server database.
- Shot speed depends on the distance you enter and the contact and arrival times the model reads from the video. You can correct those times by hand. Whether to add a dedicated ball tracker is [still open](docs/decisions/0002-ball-tracking.md).
- The simulated keeper uses assumed reaction times and reach, not measured data.
- Professional players are named for comparison only. The project isn't affiliated with or endorsed by them.

## How it was built

I built this with Claude Code, working from a written [design spec](docs/superpowers/specs/2026-10-04-footycoach-rewrite-design.md) and [phase plans](docs/superpowers/plans), with a test-first rule. The project rules the agent follows are in [`CLAUDE.md`](CLAUDE.md).
