// Browser-side single-rep, several-reps, sequence and shot flow: validate, measure + upload, analyse, then save. Nothing is written
// until the outcome arrives, so a dropped connection or closed tab leaves no record and no orphan clip.
import type { StoredConsistencyResult } from "@/lib/engine/consistency/result";
import type { AnalysisOutcome, StoredResult } from "@/lib/engine/result";
import type { StoredSequenceResult } from "@/lib/engine/sequence/result";
import type { StoredShotResult } from "@/lib/engine/shot/result";
import type { measureClip } from "@/lib/measure/measureClip";
import type { Measurements } from "@/lib/measure/types";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord, Profile } from "@/lib/store/types";
import { awardNewBadges } from "@/lib/progress/badges";
import { modeKey, previousScored, scored } from "@/lib/progress/score";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { SHOT_ID, type ShotMode } from "@/lib/shot/ids";
import { clipDuration } from "./clipDuration";

export type AnalysisMode = "single" | "consistency" | "sequence" | "shot";

/** What the player chose for a shot clip; the distance is in metres, or null when not given. */
export type ShotRequest = { mode: ShotMode; distanceM: number | null };

type Stored = StoredResult | StoredConsistencyResult | StoredSequenceResult | StoredShotResult;

export type Stage = "checking" | "measuring" | "uploading" | "analysing" | "saving";

export type ClientAnalysisResult =
  | { ok: true; analysisId: string; newBadges: string[] }
  | {
      ok: false;
      message: string;
      outcome?: AnalysisOutcome<Stored>;
    };

export interface ClientAnalysisDeps {
  store: Store;
  measure: typeof measureClip;
  fetchImpl?: typeof fetch;
  duration?: (file: Blob) => Promise<number | null>;
  onStage(s: Stage): void;
}

const MAX_BYTES = 200_000_000;
const MAX_SECONDS = 60;
const TOO_LARGE = "That clip is too large. Use a shorter or lower-quality clip.";
const CHOOSE_SHOT = "Choose a shot type.";
const TOO_LONG = "That clip is too long. Trim it under 60 seconds.";
const CONNECTION_LOST = "Connection lost. Try again.";
const GENERIC = "Something went wrong. Try again.";
const SAVE_FAILED = "Couldn't save the analysis. Try again.";

type Reply = { ok: true; body: Record<string, unknown> } | { ok: false; message: string; detail: string };

async function call(fetchImpl: typeof fetch, url: string, init: RequestInit): Promise<Reply> {
  let res: Response;
  try {
    res = await fetchImpl(url, init);
  } catch (err) {
    return {
      ok: false,
      message: CONNECTION_LOST,
      detail: `${url}: ${String(err)}`,
    };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return {
      ok: false,
      message: GENERIC,
      detail: `${url}: HTTP ${res.status}, unreadable body`,
    };
  }
  const obj = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (!res.ok) {
    const message = typeof obj.message === "string" ? obj.message : GENERIC;
    return { ok: false, message, detail: `${url}: HTTP ${res.status}` };
  }
  return { ok: true, body: obj };
}

// Failures go to the on-device crash log; a log write failure must never mask the real one.
async function logFailure(store: Store, message: string, detail: string): Promise<void> {
  await store.crashLog.add("analyze", `${message} (${detail})`).catch(() => {});
}

type Previous = {
  score: number;
  createdAt: string;
  nextStep?: string;
  count: number;
};

function previousOf(items: AnalysisRecord[], techniqueId: string, mode: AnalysisMode): Previous | undefined {
  // The new session is not saved yet, so it counts as "now".
  const found = previousScored(items, { id: "", techniqueId, mode, createdAt: new Date().toISOString() });
  if (!found) return undefined;
  const { record, score } = found;
  const nextStep = record.legacy ? undefined : (record.result as { result?: { nextStep?: unknown } } | null)?.result?.nextStep;
  const count = scored(items).filter((s) => s.record.techniqueId === techniqueId && modeKey(s.record) === mode).length;
  return { score, createdAt: record.createdAt, ...(typeof nextStep === "string" ? { nextStep } : {}), count };
}

async function save(
  store: Store,
  file: File,
  durationSec: number | null,
  techniqueId: string,
  level: Profile["level"],
  mode: AnalysisMode,
  outcome: AnalysisOutcome<Stored>,
): Promise<ClientAnalysisResult> {
  let videoId: string | undefined;
  try {
    const v = await store.videos.save(file, { durationSec: durationSec ?? 0 });
    if (v.ok) videoId = v.id;
  } catch (err) {
    // The analysis matters more than the clip: keep going without a video.
    console.error("Saving the clip failed", err);
  }
  try {
    const rec = await store.analyses.put({
      mode,
      techniqueId,
      level,
      result: outcome,
      ...(videoId ? { videoId } : {}),
    });
    return { ok: true, analysisId: rec.id, newBadges: await earnBadges(store) };
  } catch (err) {
    console.error("Saving the analysis failed", err);
    if (videoId) await store.videos.remove(videoId).catch(() => undefined);
    return { ok: false, message: SAVE_FAILED };
  }
}

// The analysis is already saved: a badge failure is logged, never surfaced as a failed analysis.
async function earnBadges(store: Store): Promise<string[]> {
  try {
    return await awardNewBadges(store);
  } catch (err) {
    await logFailure(store, "Awarding badges failed", String(err));
    return [];
  }
}

export async function runClientAnalysis(
  file: File,
  requestedId: string,
  deps: ClientAnalysisDeps,
  mode: AnalysisMode = "single",
  hints?: string[],
  shot?: ShotRequest,
): Promise<ClientAnalysisResult> {
  // Sequence and shot clips are not one chosen technique: they are always stored under their sentinel ids.
  const sequence = mode === "sequence";
  const sentinel = sequence ? SEQUENCE_ID : mode === "shot" ? SHOT_ID : null;
  const techniqueId = sentinel ?? requestedId;
  const fetchImpl = deps.fetchImpl ?? fetch;
  // A shot clip needs its type (and optional distance) from the player; never guess one.
  if (mode === "shot" && !shot) return { ok: false, message: CHOOSE_SHOT };
  if (file.size > MAX_BYTES) return { ok: false, message: TOO_LARGE };
  // Reading the duration can take a few seconds on a phone; never leave the status blank.
  deps.onStage("checking");
  const durationSec = await (deps.duration ?? clipDuration)(file);
  if (durationSec !== null && durationSec > MAX_SECONDS) return { ok: false, message: TOO_LONG };

  const [profile, history] = await Promise.all([
    deps.store.profile.get().catch(() => undefined),
    // Sequence and shot records have no score to compare against, so their history is never read.
    sentinel ? Promise.resolve([]) : deps.store.analyses.list({ techniqueId }).catch(() => []),
  ]);

  // Pose measurement is single-rep only: several reps in one clip have no single action frame.
  let measuring: Promise<Measurements | null> = Promise.resolve(null);
  if (mode === "single") {
    deps.onStage("measuring");
    measuring = deps.measure(file).catch(() => null);
  }
  deps.onStage("uploading");
  const uploading = call(fetchImpl, "/api/upload", {
    method: "POST",
    body: file,
    headers: { "Content-Type": file.type || "video/mp4" },
  });
  const [measurements, upload] = await Promise.all([measuring, uploading]);
  if (!upload.ok) {
    await logFailure(deps.store, upload.message, upload.detail);
    return { ok: false, message: upload.message };
  }
  const { fileUri, mimeType } = upload.body;
  if (typeof fileUri !== "string" || typeof mimeType !== "string") return { ok: false, message: GENERIC };

  deps.onStage("analysing");
  const previous = sentinel ? undefined : previousOf(history, techniqueId, mode);
  const analysed = await call(fetchImpl, "/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode,
      techniqueId,
      ...(sequence && hints?.length ? { hints } : {}),
      ...(mode === "shot" ? { shot } : {}),
      fileUri,
      mimeType,
      durationSec,
      measurements,
      ...(profile ? { profile } : {}),
      ...(previous ? { previous } : {}),
    }),
  });
  if (!analysed.ok) {
    await logFailure(deps.store, analysed.message, analysed.detail);
    return { ok: false, message: analysed.message };
  }
  // The server returns the outcome shape for the mode that was sent.
  const outcome = analysed.body.outcome as AnalysisOutcome<Stored> | undefined;
  if (!outcome || typeof outcome !== "object") return { ok: false, message: GENERIC };

  switch (outcome.status) {
    case "wrongTechnique":
      return {
        ok: false,
        message: `This looks like ${outcome.detected || "a different technique"}. Pick the right technique or film again.`,
        outcome,
      };
    case "error":
      await logFailure(deps.store, outcome.message || GENERIC, "analysis error outcome");
      return { ok: false, message: outcome.message || GENERIC, outcome };
    case "ok":
    case "refilm":
      deps.onStage("saving");
      return save(deps.store, file, durationSec, techniqueId, profile?.level ?? "intermediate", mode, outcome);
    default:
      return { ok: false, message: GENERIC };
  }
}
