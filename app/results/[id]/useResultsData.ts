"use client";

import { useEffect, useState } from "react";
import { loadProsForCategory, techniqueIndex } from "@/content/client";
import { toView, type ResultsView } from "@/lib/results/view";
import type { Store } from "@/lib/store/store";

export type ProLine = { name: string; short: string; style: string };
export type LoadPros = typeof loadProsForCategory;

export type ResultsData =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "ready"; view: ResultsView; techniqueName: string; videoUrl?: string; pro?: ProLine };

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

/** Loads the record, the previous score of the same technique, the clip and the closest pro. */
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
      const history = await optional("history", () => store.analyses.list({ techniqueId: record.techniqueId }));
      const idx = history?.findIndex((r) => r.id === record.id) ?? -1;
      const previous = idx >= 0 ? history?.[idx + 1] : undefined;
      const view = toView(record, previous);
      if (!view) return live && setData({ kind: "missing" });
      const videoId = record.videoId;
      const blob = videoId ? await optional("clip", () => store.videos.get(videoId)) : undefined;
      const proId = view.matchedProId;
      const pro = proId ? await optional("pro", () => findPro(record.techniqueId, proId, loadPros)) : undefined;
      if (!live) return;
      if (blob) videoUrl = URL.createObjectURL(blob);
      const techniqueName = techniqueIndex.find((t) => t.id === record.techniqueId)?.name ?? "Analysis";
      setData({ kind: "ready", view, techniqueName, videoUrl, pro });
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
