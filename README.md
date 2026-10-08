# FootyCoach

AI soccer-coaching web app. Film a technique, upload it and get a scored biomechanical analysis plus a comparison to professional players. See CLAUDE.md for project rules and docs/ for the design spec and plans.

## Setup

Requires Node 20 or newer.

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
npm run eval   # coming in task 13
```
