# Ball-tracking spike (phase 5b, Task 8)

Spike only: no app code imports anything here. It measures whether a real ball tracker finds the
contact and arrival times of a shot better than Gemini does. The decision is recorded in
`docs/decisions/0002-ball-tracking.md`.

Inputs are the shot clips in `eval/clips/shot-*/` (`clip.mp4` or `clip.mov` plus `manifest.json`
with hand-marked `expected.contactTime` / `expected.arrivalTime` in seconds; see `eval/README.md`).
Every tracker writes `out/<clip>.<source>.json`:

```json
{ "clip": "shot-…", "source": "mediapipe-efficientdet_lite0", "fps": 30, "contact": 0.667, "arrival": 1.333,
  "elapsedMs": 4200, "frames": [{ "t": 0, "x": 0.41, "y": 0.77, "w": 0.02, "h": 0.03, "score": 0.61 }] }
```

One frame entry per sampled frame; `x, y, w, h` are the ball box (top-left corner, width, height)
as fractions of the frame, and `x, y, w, h, score` are `null` when no ball was found.

## Contact / arrival heuristic (`heuristic.mjs`, shared by all trackers)

- Rest position: median centre of the first 5 detections.
- Contact: the first detection more than max(half a ball width, 1% of frame width) from rest, with
  the next 2 detections also moved. Its time is the contact time.
- Arrival (after contact): the first missing frame of a 3-frame gap (ball left the frame or vanished
  into the net), or the first detection whose speed fell below 20% of the peak (net stopped it).
- No goal line is detected: arrival is a proxy that lands at or after the line for side-on shots.

## (a) MediaPipe Object Detector — free, in the browser

1. Serve this folder over http (module imports do not load from `file://`):
   `npx http-server scripts/spike/ball-track -p 8090`
2. Open `http://localhost:8090/mediapipe.html`.
3. Pick the clip, type its folder name (e.g. `shot-openplay-11m-tl`), set the step rate (30, or the
   native rate such as 60 or 240 for slow motion), pick EfficientDet-Lite0 or -Lite2, press Track.
4. It seeks frame by frame, runs the detector in IMAGE mode, keeps "sports ball" detections with
   score >= 0.2 (best per frame), proposes contact and arrival, and downloads `<clip>.mediapipe.json`.
   Move it into `scripts/spike/ball-track/out/`.

Loads `@mediapipe/tasks-vision@0.10.14` from cdn.jsdelivr.net and the model from
`storage.googleapis.com/mediapipe-models/object_detector/…`.

## (b) SAM 3 on fal.ai — hosted, paid

`npx tsx scripts/spike/ball-track/sam3-fal.ts [--only shot-a,shot-b] [--fps 30]`

- Needs `FAL_KEY` in `.env.local` or the environment; without it prints `FAL_KEY not set — skipped`.
- Sends each clip (as a base64 data URI) to `fal-ai/sam-3/video` with prompt "soccer ball". Clips
  leave the machine and it costs money (see the ADR).
- Writes `out/<clip>.sam3.raw.json` (the full response) and `out/<clip>.sam3.json`.
- The model's inputs/outputs were checked on fal.ai's API page; the raw queue REST calls are
  **unverified**. The documented output of this endpoint has no numeric per-frame boxes (only a zip
  of overlay images), so `frames` may come back empty with `"unverifiedShape": true`. Then inspect
  the raw response; `fal-ai/sam-3/video-rle` documents boxes/scores and may be the better endpoint.

## (c) Gemini — from the eval

`npm run eval -- --only shot-a,shot-b` writes `eval/runs/<stamp>--<label>.json`; each shot row holds
the median model `contactSec` / `arrivalSec`.

## Compare

`npx tsx scripts/spike/ball-track/compare.ts [--run eval/runs/<file>.json] [--only shot-a,shot-b]`

Prints, per clip and source, hand-marked / tracker / error for contact and arrival, then the mean
and max absolute error per source. A missing output is shown as skipped. Without `--run` it uses the
newest `eval/runs/*.json`.
