import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runClientAnalysis, type Stage } from "@/lib/analyze/runClientAnalysis";
import { clipDuration } from "@/lib/analyze/clipDuration";
import type { AnalysisOutcome } from "@/lib/engine/result";
import type { Measurements } from "@/lib/measure/types";
import { techniqueIndex } from "@/content/client";
import { createStore, openDb, type Store } from "@/lib/store/store";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { SHOT_ID } from "@/lib/shot/ids";

let n = 0;
let store: Store;

beforeEach(async () => {
  store = createStore(await openDb(`analyze-test-${n++}`));
  day = 1;
});

const clip = (size = 100) => new File([new Uint8Array(size)], "clip.mp4", { type: "video/mp4" });

const measurements: Measurements = {
  actionTimeSec: 1.2,
  torsoLeanSetup: 10,
  torsoLeanAction: 12,
  torsoLeanFollow: null,
  leftKneeAction: 140,
  rightKneeAction: null,
  twistAction: null,
  armSpreadAction: null,
  headTiltAction: null,
  framesTracked: 10,
  framesTotal: 12,
};

const result = {
  overallScore: 72,
  nextStep: "Lock the ankle",
} as unknown as Extract<AnalysisOutcome, { status: "ok" }>["result"];
const okOutcome: AnalysisOutcome = { status: "ok", result };
const wrong: AnalysisOutcome = {
  status: "wrongTechnique",
  detected: "a volley",
  reason: "r",
  confidence: 90,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const uploadBody = {
  fileUri: "https://files.example/abc",
  mimeType: "video/mp4",
  expiresAt: "2026-10-10T00:00:00Z",
};

function fakeFetch(analyze: () => Promise<Response> | Response) {
  return vi.fn(async (url: RequestInfo | URL) => {
    if (String(url) === "/api/upload") return json(uploadBody);
    if (String(url) === "/api/analyze") return analyze();
    throw new Error(`unexpected ${String(url)}`);
  });
}

function deps(fetchImpl: ReturnType<typeof fakeFetch>, extra: Partial<Parameters<typeof runClientAnalysis>[2]> = {}) {
  const stages: Stage[] = [];
  return {
    stages,
    d: {
      store,
      measure: vi.fn(async () => measurements),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      duration: vi.fn(async () => 8),
      onStage: (s: Stage) => stages.push(s),
      ...extra,
    },
  };
}

const counts = async () => ({
  analyses: (await store.analyses.list()).length,
  videos: (await store.videos.usage()).count,
});

const crashes = () => store.crashLog.list();

/** Stores a record with a fixed past createdAt, so ordering never depends on the wall clock. */
let day = 1;
async function putPast(r: Parameters<Store["analyses"]["put"]>[0]) {
  const rec = await store.analyses.put(r);
  const dated = { ...rec, createdAt: `2026-01-${String(day++).padStart(2, "0")}T00:00:00.000Z` };
  await store.db.put("analyses", dated);
  return dated;
}

const analyzeBody = (f: ReturnType<typeof fakeFetch>) => {
  const call = f.mock.calls.find(([u]) => String(u) === "/api/analyze") as unknown as [string, RequestInit];
  return JSON.parse(String(call[1].body));
};

describe("runClientAnalysis", () => {
  it("returns newly earned badges and awards them once", async () => {
    const shooting = techniqueIndex.filter((t) => t.category === "shooting").map((t) => t.id);
    const high = { status: "ok", result: { overallScore: 76 } } as unknown as AnalysisOutcome;
    for (const id of shooting.slice(0, 2)) await store.analyses.put({ mode: "single", techniqueId: id, level: "intermediate", result: high });
    const f = fakeFetch(() => json({ outcome: high }));
    const r = await runClientAnalysis(clip(), shooting[2], deps(f).d);
    expect(r).toMatchObject({ ok: true, newBadges: ["finisher"] });
    const again = await runClientAnalysis(clip(), shooting[2], deps(f).d);
    expect(again).toMatchObject({ ok: true, newBadges: [] });
  });

  it("still succeeds and logs when awarding badges fails", async () => {
    vi.spyOn(store.badges, "list").mockRejectedValue(new Error("boom"));
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    const r = await runClientAnalysis(clip(), "curl", deps(f).d);
    expect(r).toMatchObject({ ok: true, newBadges: [] });
    expect((await crashes()).some((c) => c.message.startsWith("Awarding badges failed"))).toBe(true);
  });

  it("saves one video and one analysis and returns its id, reporting stages in order", async () => {
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    const { d, stages } = deps(f);
    const r = await runClientAnalysis(clip(), "curl", d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const saved = await store.analyses.get(r.analysisId);
    expect(saved).toMatchObject({
      mode: "single",
      techniqueId: "curl",
      level: "intermediate",
      result: okOutcome,
    });
    expect(saved?.videoId).toEqual(expect.any(String));
    expect(await counts()).toEqual({ analyses: 1, videos: 1 });
    expect(stages).toEqual(["checking", "measuring", "uploading", "analysing", "saving"]);

    const uploadInit = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(uploadInit[0]).toBe("/api/upload");
    expect(uploadInit[1].method).toBe("POST");
    expect((uploadInit[1].headers as Record<string, string>)["Content-Type"]).toBe("video/mp4");
    expect(analyzeBody(f)).toEqual({
      mode: "single",
      techniqueId: "curl",
      fileUri: uploadBody.fileUri,
      mimeType: "video/mp4",
      durationSec: 8,
      measurements,
    });
  });

  it("sends the profile and the previous attempt, and stores the profile level", async () => {
    await store.profile.set({
      name: "K",
      foot: "right",
      level: "advanced",
      units: "metric",
      proGender: "all",
    });
    await putPast({
      mode: "single",
      techniqueId: "curl",
      level: "advanced",
      result: { score: 40 },
      legacy: true,
    });
    await putPast({
      mode: "single",
      techniqueId: "curl",
      level: "advanced",
      result: okOutcome,
    });
    const latest = (await store.analyses.list({ techniqueId: "curl" }))[0];
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    const { d } = deps(f);
    const r = await runClientAnalysis(clip(), "curl", d);
    if (!r.ok) throw new Error("expected ok");
    const body = analyzeBody(f);
    expect(body.profile).toMatchObject({ name: "K", level: "advanced" });
    expect(body.previous).toEqual({
      score: 72,
      createdAt: latest.createdAt,
      nextStep: "Lock the ankle",
      count: 2,
    });
    expect((await store.analyses.get(r.analysisId))?.level).toBe("advanced");
  });

  describe("consistency mode", () => {
    const cResult = {
      sessionScore: 64,
      consistencyScore: 80,
      nextStep: "Same plant foot",
    };
    const cOutcome = {
      status: "ok",
      result: cResult,
    } as unknown as AnalysisOutcome;

    it("never measures, sends mode and null measurements, and stores mode consistency", async () => {
      const f = fakeFetch(() => json({ outcome: cOutcome }));
      const { d, stages } = deps(f);
      const r = await runClientAnalysis(clip(), "curl", d, "consistency");
      if (!r.ok) throw new Error("expected ok");
      expect(d.measure).not.toHaveBeenCalled();
      expect(stages).toEqual(["checking", "uploading", "analysing", "saving"]);
      expect(analyzeBody(f)).toMatchObject({
        mode: "consistency",
        measurements: null,
      });
      expect(await store.analyses.get(r.analysisId)).toMatchObject({
        mode: "consistency",
        result: cOutcome,
      });
    });

    it("takes previous from the latest consistency record, ignoring a newer single one", async () => {
      await putPast({
        mode: "consistency",
        techniqueId: "curl",
        level: "beginner",
        result: cOutcome,
      });
      await putPast({
        mode: "single",
        techniqueId: "curl",
        level: "beginner",
        result: okOutcome,
      });
      const consistency = (await store.analyses.list({ techniqueId: "curl" })).find((a) => a.mode === "consistency")!;
      const f = fakeFetch(() => json({ outcome: cOutcome }));
      await runClientAnalysis(clip(), "curl", deps(f).d, "consistency");
      expect(analyzeBody(f).previous).toEqual({
        score: 64,
        createdAt: consistency.createdAt,
        nextStep: "Same plant foot",
        count: 1,
      });
    });

    it("skips repless refilm sessions when choosing previous, and counts only comparable ones", async () => {
      const real = { status: "ok", result: { ...cResult, reps: [{ repNumber: 1 }, { repNumber: 2 }] } } as unknown as AnalysisOutcome;
      const repless = {
        status: "refilm",
        reason: "No complete reps were found. Film at least two reps.",
        filmingTips: [],
        result: { sessionScore: 0, consistencyScore: 10, nextStep: "x", reps: [] },
      } as unknown as AnalysisOutcome;
      await putPast({ mode: "consistency", techniqueId: "curl", level: "beginner", result: real });
      await putPast({ mode: "consistency", techniqueId: "curl", level: "beginner", result: repless });
      const first = (await store.analyses.list({ techniqueId: "curl" })).find(
        (a) => (a.result as { status: string }).status === "ok",
      )!;
      const f = fakeFetch(() => json({ outcome: cOutcome }));
      await runClientAnalysis(clip(), "curl", deps(f).d, "consistency");
      expect(analyzeBody(f).previous).toEqual({ score: 64, createdAt: first.createdAt, nextStep: "Same plant foot", count: 1 });
    });

    it("uses the older scored session when an unscored refilm sits between", async () => {
      const refilm = { status: "refilm", reason: "r", filmingTips: [], result: { ...result, overallScore: 0 } } as unknown as AnalysisOutcome;
      await putPast({ mode: "single", techniqueId: "curl", level: "beginner", result: okOutcome });
      const first = (await store.analyses.list({ techniqueId: "curl" }))[0];
      await putPast({ mode: "single", techniqueId: "curl", level: "beginner", result: refilm });
      const f = fakeFetch(() => json({ outcome: okOutcome }));
      await runClientAnalysis(clip(), "curl", deps(f).d);
      expect(analyzeBody(f).previous).toMatchObject({ score: 72, createdAt: first.createdAt, count: 1 });
    });

    it("sends no previous when every consistency session was repless", async () => {
      const repless = { status: "refilm", reason: "r", filmingTips: [], result: { sessionScore: 0, reps: [] } } as unknown as AnalysisOutcome;
      await putPast({ mode: "consistency", techniqueId: "curl", level: "beginner", result: repless });
      const f = fakeFetch(() => json({ outcome: cOutcome }));
      await runClientAnalysis(clip(), "curl", deps(f).d, "consistency");
      expect(analyzeBody(f).previous).toBeUndefined();
    });

    it("single mode ignores consistency records", async () => {
      await putPast({
        mode: "consistency",
        techniqueId: "curl",
        level: "beginner",
        result: cOutcome,
      });
      const f = fakeFetch(() => json({ outcome: okOutcome }));
      await runClientAnalysis(clip(), "curl", deps(f).d);
      expect(analyzeBody(f).previous).toBeUndefined();
    });
  });

  it("reads a legacy previous score", async () => {
    await putPast({
      mode: "single",
      techniqueId: "curl",
      level: "beginner",
      result: { score: 40 },
      legacy: true,
    });
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    await runClientAnalysis(clip(), "curl", deps(f).d);
    expect(analyzeBody(f).previous).toMatchObject({ score: 40, count: 1 });
    expect(analyzeBody(f).previous.nextStep).toBeUndefined();
  });

  it("saves a refilm outcome", async () => {
    const refilm: AnalysisOutcome = {
      status: "refilm",
      reason: "dark",
      filmingTips: ["Use light"],
      result,
    };
    const r = await runClientAnalysis(clip(), "curl", deps(fakeFetch(() => json({ outcome: refilm }))).d);
    expect(r.ok).toBe(true);
    expect(await counts()).toEqual({ analyses: 1, videos: 1 });
  });

  it("saves nothing for wrongTechnique and returns the outcome", async () => {
    const r = await runClientAnalysis(clip(), "curl", deps(fakeFetch(() => json({ outcome: wrong }))).d);
    expect(r).toEqual({
      ok: false,
      message: "This looks like a volley. Pick the right technique or film again.",
      outcome: wrong,
    });
    expect(await counts()).toEqual({ analyses: 0, videos: 0 });
  });

  it("returns an error outcome's message and saves nothing", async () => {
    const err: AnalysisOutcome = {
      status: "error",
      message: "Couldn't read the clip. Try again.",
    };
    const r = await runClientAnalysis(clip(), "curl", deps(fakeFetch(() => json({ outcome: err }))).d);
    expect(r).toMatchObject({
      ok: false,
      message: "Couldn't read the clip. Try again.",
    });
    expect(await counts()).toEqual({ analyses: 0, videos: 0 });
    const log = await crashes();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ context: "analyze" });
    expect(log[0].message).toContain("Couldn't read the clip. Try again.");
  });

  it("saves nothing when fetch rejects mid-analysis", async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    const r = await runClientAnalysis(clip(), "curl", deps(f).d);
    expect(r).toEqual({ ok: false, message: "Connection lost. Try again." });
    expect(await counts()).toEqual({ analyses: 0, videos: 0 });
    const log = await crashes();
    expect(log).toHaveLength(1);
    expect(log[0].context).toBe("analyze");
    expect(log[0].message).toContain("Connection lost. Try again.");
    expect(log[0].message).toContain("Failed to fetch");
  });

  it("passes an API error message through", async () => {
    const f = vi.fn(async () => json({ message: "That file isn't a video." }, 415));
    const r = await runClientAnalysis(clip(), "curl", deps(f).d);
    expect(r).toEqual({ ok: false, message: "That file isn't a video." });
    expect(await counts()).toEqual({ analyses: 0, videos: 0 });
    const first = await crashes();
    expect(first).toHaveLength(1);
    expect(first[0].message).toContain("That file isn't a video.");
    expect(first[0].message).toContain("415");
    const f2 = fakeFetch(() => new Response("oops", { status: 500 }));
    expect(await runClientAnalysis(clip(), "curl", deps(f2).d)).toEqual({
      ok: false,
      message: "Something went wrong. Try again.",
    });
    expect(await counts()).toEqual({ analyses: 0, videos: 0 });
    expect(await crashes()).toHaveLength(2);
  });

  it("still returns the failure when the crash log cannot be written", async () => {
    vi.spyOn(store.crashLog, "add").mockRejectedValue(new Error("disk"));
    const err: AnalysisOutcome = {
      status: "error",
      message: "Couldn't read the clip. Try again.",
    };
    const r = await runClientAnalysis(clip(), "curl", deps(fakeFetch(() => json({ outcome: err }))).d);
    expect(r).toMatchObject({
      ok: false,
      message: "Couldn't read the clip. Try again.",
    });
  });

  it("rejects a 201 MB file before any fetch", async () => {
    const big = clip();
    Object.defineProperty(big, "size", { value: 201_000_000 });
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    const { d } = deps(f);
    const r = await runClientAnalysis(big, "curl", d);
    expect(r).toEqual({
      ok: false,
      message: "That clip is too large. Use a shorter or lower-quality clip.",
    });
    expect(f).not.toHaveBeenCalled();
    expect(d.measure).not.toHaveBeenCalled();
  });

  it("rejects a clip longer than 60 s before any fetch", async () => {
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    const { d, stages } = deps(f, { duration: async () => 61 });
    const r = await runClientAnalysis(clip(), "curl", d);
    expect(r).toEqual({
      ok: false,
      message: "That clip is too long. Trim it under 60 seconds.",
    });
    expect(stages).toEqual(["checking"]);
    expect(f).not.toHaveBeenCalled();
  });

  it("sends null duration and null measurements when both are unavailable", async () => {
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    const { d } = deps(f, {
      duration: async () => null,
      measure: vi.fn(async () => Promise.reject(new Error("gpu"))),
    });
    const r = await runClientAnalysis(clip(), "curl", d);
    expect(r.ok).toBe(true);
    expect(analyzeBody(f)).toMatchObject({
      durationSec: null,
      measurements: null,
    });
  });

  it("still saves the analysis without videoId when the video store is full", async () => {
    vi.spyOn(store.videos, "save").mockResolvedValue({
      ok: false,
      reason: "quota",
    });
    const r = await runClientAnalysis(clip(), "curl", deps(fakeFetch(() => json({ outcome: okOutcome }))).d);
    if (!r.ok) throw new Error("expected ok");
    const saved = await store.analyses.get(r.analysisId);
    expect(saved).toBeDefined();
    expect(saved?.videoId).toBeUndefined();
  });

  it("deletes the saved video when the analysis cannot be saved", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(store.analyses, "put").mockRejectedValue(new Error("disk"));
    const r = await runClientAnalysis(clip(), "curl", deps(fakeFetch(() => json({ outcome: okOutcome }))).d);
    expect(r).toEqual({
      ok: false,
      message: "Couldn't save the analysis. Try again.",
    });
    expect(await counts()).toEqual({ analyses: 0, videos: 0 });
    spy.mockRestore();
  });
});

describe("runClientAnalysis sequence mode", () => {
  const sOutcome = {
    status: "ok",
    result: { techniques: [], transitions: [], overallFlowScore: 70 },
  } as unknown as AnalysisOutcome;

  it("never measures, sends mode, the sentinel id and the hints in order, and stores mode sequence", async () => {
    const f = fakeFetch(() => json({ outcome: sOutcome }));
    const { d, stages } = deps(f);
    const r = await runClientAnalysis(clip(), SEQUENCE_ID, d, "sequence", ["power", "roulette", "power"]);
    if (!r.ok) throw new Error("expected ok");
    expect(d.measure).not.toHaveBeenCalled();
    expect(stages).toEqual(["checking", "uploading", "analysing", "saving"]);
    expect(analyzeBody(f)).toEqual({
      mode: "sequence",
      techniqueId: SEQUENCE_ID,
      hints: ["power", "roulette", "power"],
      fileUri: uploadBody.fileUri,
      mimeType: "video/mp4",
      durationSec: 8,
      measurements: null,
    });
    expect(await store.analyses.get(r.analysisId)).toMatchObject({
      mode: "sequence",
      techniqueId: SEQUENCE_ID,
      result: sOutcome,
    });
  });

  it("sends no previous and does not read history", async () => {
    await store.analyses.put({ mode: "sequence", techniqueId: SEQUENCE_ID, level: "intermediate", result: sOutcome });
    const list = vi.spyOn(store.analyses, "list");
    const f = fakeFetch(() => json({ outcome: sOutcome }));
    await runClientAnalysis(clip(), SEQUENCE_ID, deps(f).d, "sequence");
    const body = analyzeBody(f);
    expect(body).not.toHaveProperty("previous");
    expect(body).not.toHaveProperty("hints");
    expect(list.mock.calls.some(([q]) => q?.techniqueId === SEQUENCE_ID)).toBe(false);
  });

  it("uses the sentinel id even when given a catalogue id", async () => {
    const f = fakeFetch(() => json({ outcome: sOutcome }));
    const r = await runClientAnalysis(clip(), "curl", deps(f).d, "sequence");
    if (!r.ok) throw new Error("expected ok");
    expect(analyzeBody(f).techniqueId).toBe(SEQUENCE_ID);
    expect((await store.analyses.get(r.analysisId))?.techniqueId).toBe(SEQUENCE_ID);
  });

  it("never sends hints in single mode", async () => {
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    await runClientAnalysis(clip(), "curl", deps(f).d, "single", ["power"]);
    expect(analyzeBody(f)).not.toHaveProperty("hints");
  });
});

describe("runClientAnalysis shot mode", () => {
  const shotOutcome = {
    status: "ok",
    result: { zone: "TL", shotQuality: 70, mode: "penalty", distanceM: 11 },
  } as unknown as AnalysisOutcome;

  it("never measures or reads history, sends the sentinel id and the shot, and stores mode shot", async () => {
    await store.analyses.put({ mode: "shot", techniqueId: SHOT_ID, level: "intermediate", result: shotOutcome });
    const list = vi.spyOn(store.analyses, "list");
    const f = fakeFetch(() => json({ outcome: shotOutcome }));
    const { d, stages } = deps(f);
    const r = await runClientAnalysis(clip(), "curl", d, "shot", ["power"], { mode: "penalty", distanceM: 11 });
    if (!r.ok) throw new Error("expected ok");
    expect(d.measure).not.toHaveBeenCalled();
    expect(list.mock.calls.some(([q]) => q?.techniqueId === SHOT_ID)).toBe(false);
    expect(stages).toEqual(["checking", "uploading", "analysing", "saving"]);
    expect(analyzeBody(f)).toEqual({
      mode: "shot",
      techniqueId: SHOT_ID,
      shot: { mode: "penalty", distanceM: 11 },
      fileUri: uploadBody.fileUri,
      mimeType: "video/mp4",
      durationSec: 8,
      measurements: null,
    });
    expect(await store.analyses.get(r.analysisId)).toMatchObject({
      mode: "shot",
      techniqueId: SHOT_ID,
      result: shotOutcome,
    });
  });

  it("refuses a shot clip with no shot options before uploading", async () => {
    const f = fakeFetch(() => json({ outcome: shotOutcome }));
    const { d, stages } = deps(f);
    const before = await counts();
    const r = await runClientAnalysis(clip(), SHOT_ID, d, "shot");
    expect(r).toEqual({ ok: false, message: "Choose a shot type." });
    expect(f).not.toHaveBeenCalled();
    expect(stages).toEqual([]);
    expect(await counts()).toEqual(before);
  });

  it("never sends shot options outside shot mode", async () => {
    const f = fakeFetch(() => json({ outcome: okOutcome }));
    await runClientAnalysis(clip(), "curl", deps(f).d, "single", undefined, { mode: "penalty", distanceM: 11 });
    expect(analyzeBody(f)).not.toHaveProperty("shot");
  });
});

describe("clipDuration", () => {
  beforeEach(() => {
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:clip"),
      revokeObjectURL: vi.fn(),
    });
  });

  it("returns the duration once metadata loads", async () => {
    const real = document.createElement.bind(document);
    let video: HTMLVideoElement | undefined;
    const spy = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = real(tag);
      if (tag === "video") video = el as HTMLVideoElement;
      return el;
    });
    const p = clipDuration(clip());
    Object.defineProperty(video!, "duration", { value: 9.5 });
    video!.dispatchEvent(new Event("loadedmetadata"));
    await expect(p).resolves.toBe(9.5);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:clip");
    spy.mockRestore();
  });

  it("returns null when metadata never loads", async () => {
    vi.useFakeTimers();
    const p = clipDuration(clip());
    await vi.advanceTimersByTimeAsync(5000);
    await expect(p).resolves.toBeNull();
    vi.useRealTimers();
  });
});
