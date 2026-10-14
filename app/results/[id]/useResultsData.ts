"use client";

import { useEffect, useState } from "react";
import { loadProsForCategory, techniqueIndex } from "@/content/client";
import { previousScored } from "@/lib/progress/score";
import { toConsistencyView, type ConsistencyView } from "@/lib/results/consistencyView";
import { toSequenceView, type SequenceView } from "@/lib/results/sequenceView";
import { toShotView, type ShotView } from "@/lib/results/shotView";
import { toView, type ResultsView } from "@/lib/results/view";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";

export type ProLine = { name: string; short: string; style: string };
export type LoadPros = typeof loadProsForCategory;

export type ResultsData =
  | { kind: "loading" }
  | { kind: "missing" }
  | ({ kind: "ready"; record: AnalysisRecord; techniqueName: string; videoUrl?: string; pro?: ProLine; outcome?: unknown } & ModeView);

type ModeView =
  | { mode: "single"; view: ResultsView }
  | { mode: "consistency"; view: ConsistencyView }
  | { mode: "sequence"; view: SequenceView }
  | { mode: "shot"; view: ShotView };

/** Picks the adapter for the record's mode; the previous record is always of the same mode. */
function viewOf(record: AnalysisRecord, previous?: AnalysisRecord): ModeView | null {
  if (record.mode === "sequence") {
    // Sequence results have no delta, so no previous record is needed.
    const view = toSequenceView(record);
    return view && { mode: "sequence", view };
  }
  if (record.mode === "shot") {
    // Shot results have no delta either.
    const view = toShotView(record);
    return view && { mode: "shot", view };
  }
  if (record.mode === "consistency") {
    const view = toConsistencyView(record, previous);
    return view && { mode: "consistency", view };
  }
  const view = toView(record, previous);
  return view && { mode: "single", view };
}

async function findPro(techniqueId: string, proId: string, loadPros: LoadPros): Promise<ProLine | undefined> {
  const tech = techniqueIndex.find((t) => t.id === techniqueId);
  if (!tech) return undefined;
  const { pros, players } = await loadPros(tech.category);
  const pro = pros.find((p) => p.id === proId);
  const player = pro && players.find((p) => p.id === pro.playerId);
  return pro && player ? { name: player.name, short: player.short, style: pro.style } : undefined;
}

/** Optional extras never sink the page: a failed lookup just leaves that part out. */
async function optional<T>(what: string, f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch (err) {
    console.error(`Loading the ${what} failed`, err);
    return undefined;
  }
}

/** Loads the record, the previous record of the same technique and mode, the clip and the closest pro. */
export function useResultsData(
  id: string,
  storeP: Promise<Store> | undefined,
  loadPros: LoadPros = loadProsForCategory,
): ResultsData {
  const [data, setData] = useState<ResultsData>({ kind: "loading" });
  const [loadedId, setLoadedId] = useState(id);
  if (loadedId !== id) {
    // Reset during render so a new id never shows the previous analysis.
    setLoadedId(id);
    setData({ kind: "loading" });
  }

  useEffect(() => {
    if (!storeP) return;
    let live = true;
    let videoUrl: string | undefined;
    (async () => {
      const store = await storeP;
      const record = await store.analyses.get(id);
      if (!record) return live && setData({ kind: "missing" });
      const sequence = record.mode === "sequence";
      const shot = record.mode === "shot";
      const history = sequence || shot
        ? undefined
        : await optional("history", () => store.analyses.list({ techniqueId: record.techniqueId }));
      const previous = history ? previousScored(history, record)?.record : undefined;
      const modeView = viewOf(record, previous);
      if (!modeView) return live && setData({ kind: "missing" });
      const videoId = record.videoId;
      const blob = videoId ? await optional("clip", () => store.videos.get(videoId)) : undefined;
      const proId = modeView.mode === "single" ? modeView.view.matchedProId : undefined;
      const pro = proId ? await optional("pro", () => findPro(record.techniqueId, proId, loadPros)) : undefined;
      if (!live) return;
      if (blob) videoUrl = URL.createObjectURL(blob);
      const techniqueName = sequence
        ? "Sequence"
        : shot
          ? "Shot"
          : (techniqueIndex.find((t) => t.id === record.techniqueId)?.name ?? "Analysis");
      setData({ kind: "ready", record, ...modeView, techniqueName, videoUrl, pro, outcome: record.legacy ? undefined : record.result });
    })().catch((err) => {
      console.error(err);
      if (live) setData({ kind: "missing" });
    });
    return () => {
      live = false;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [id, storeP, loadPros]);

  return data;
}
