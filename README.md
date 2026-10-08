# FootyCoach

AI soccer-coaching web app. Film a technique, upload it and get a scored biomechanical analysis plus a comparison to professional players. See CLAUDE.md for project rules and docs/ for the design spec and plans.

## Setup

Requires Node 20.12 or newer (the eval script reads `.env.local` with `process.loadEnvFile`).

```
npm install
```

Create `.env.local` in the repo root:

```
GEMINI_API_KEY=your-gemini-key
ANTHROPIC_API_KEY=your-anthropic-key   # needed later, not yet used
```

## Run

```
npm run dev
```

The app is at http://localhost:3000.

## Use it from a phone

Expose the dev server through ngrok on your fixed domain. Always turn on access protection, because the app calls paid APIs with your keys:

```
ngrok http --url=<your-domain> 3000 --basic-auth "user:password"
```

or restrict it to your Google account:

```
ngrok http --url=<your-domain> 3000 --oauth google --oauth-allow-email <you>
```

## Test and build

```
npm test
npm run build
```

## Eval

`npm run eval` runs the real analysis engine against the clips in `eval/clips/` (see `eval/README.md` for the manifest format) and writes a Markdown and JSON report to `eval/runs/`. It calls Gemini with `GEMINI_API_KEY` from `.env.local`, so it costs money.

```
npm run eval                                  # current engine config, 3 runs per clip
npm run eval -- --model <model-id>            # override the main model
npm run eval -- --video fixedFps|agentic      # override video processing
npm run eval -- --compare                     # configs A, B and C from lib/engine/config/models.ts
npm run eval -- --runs 5                      # runs per clip (default 3)
npm run eval -- --only clip-a,clip-b          # only these clip folders
```

`--compare` cannot be combined with `--model` or `--video`.
