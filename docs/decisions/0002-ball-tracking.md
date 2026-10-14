# 0002 — Ball tracking for the shot analyser

**Status: pending — no shot clips yet.** The spike scripts are committed (`scripts/spike/ball-track/`);
nothing has been measured.

## Context

The shot analyser (phase 5b) needs two moments from the clip: ball contact and the ball reaching the
goal line. Speed is `distance ÷ (flight time ÷ slow-motion factor)`, so the times drive the speed and
the keeper verdicts. Today Gemini reports them as clip times, and the player can correct them on the
paused video ("Set contact here" / "Set arrival here").

The old app's browser CV was not ported:

- it read only 18 frames at 640×360, too few to catch a ball in flight;
- it treated any white pixel blob as the ball and any two bright vertical features as goal posts;
- it had no depth or perspective, and fell back to "goal = 20% of frame width";
- its own prompt told the model to ignore the speed it produced.

A real tracker could find contact and arrival automatically and later draw the ball's path. This ADR
decides whether one is worth integrating, based on measured timing errors on Konrad's clips.

## Options

| Option | How | Cost per clip | Notes |
| --- | --- | --- | --- |
| A. Gemini only (today) | Model reports `contactTime` / `arrivalTime` | Already paid in the analysis | No extra code; accuracy unknown until measured; player can correct |
| B. MediaPipe Object Detector | EfficientDet-Lite0/2, COCO "sports ball", every frame, in the browser (`@mediapipe/tasks-vision` already loaded) | Free; device time to seek and detect every frame (to measure) | Small, fast-moving and motion-blurred balls are hard for COCO detectors; no data leaves the device |
| C. SAM 3 video tracking on fal.ai | Text prompt "soccer ball", tracks through the clip | About $0.10–0.40 per clip by the plan's estimate; fal's rate of about $0.005 per 16 frames gives about $0.06 for 6 s at 30 fps (confirm from the invoice) | Needs an account and `FAL_KEY`; clips are sent to fal.ai; endpoint's per-frame box output unverified (see the spike README) |

All three are judged with the same heuristic for contact (ball starts moving) and arrival (ball
stops or leaves the frame); see `scripts/spike/ball-track/heuristic.mjs`.

## Results

Not measured yet. To be filled from `compare.ts`:

| Clip | Mode / distance | MediaPipe contact / arrival error (s) | SAM 3 error (s) | Gemini error (s) |
| --- | --- | --- | --- | --- |
| – | – | – | – | – |

Cost per clip (MediaPipe device time, SAM 3 invoice, Gemini tokens from the eval report): –

## Decision

Pending. Proposed rule: integrate a tracker in a later phase only if its mean absolute error on both
times is clearly below Gemini's (at least 0.05 s better, i.e. more than one frame at 30 fps) and it
finds the ball in most clips, including the slow-motion one. Otherwise keep Gemini plus manual
correction.

## How to finish this ADR

1. Konrad films 4–6 shots at an empty goal, side-on, whole goal in frame (mixed modes, one slow
   motion, one miss), and adds `eval/clips/shot-*/` with hand-marked `contactTime` / `arrivalTime`
   (see `eval/README.md`, "Shot clips").
2. Run the eval on them: `npm run eval -- --only <shot clips>`.
3. Run `mediapipe.html` on each clip (Lite0, then Lite2 if Lite0 misses the ball) and move the JSONs
   into `scripts/spike/ball-track/out/`.
4. If Konrad decides to use fal.ai: add `FAL_KEY` to `.env.local` and run `sam3-fal.ts`; check that
   the response has per-frame boxes (else try `fal-ai/sam-3/video-rle`). Otherwise mark SAM 3 skipped.
5. Run `compare.ts`, paste the table and the costs into Results, write the Decision, set the status to
   accepted, and commit (`docs: ball tracking spike`).
