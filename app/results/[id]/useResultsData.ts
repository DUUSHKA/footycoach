"use client";

import { useEffect, useState } from "react";
import { loadProsForCategory, techniqueIndex } from "@/content/client";
import { toView, type ResultsView } from "@/lib/results/view";
import type { Store } from "@/lib/store/store";

export type ProLine = { name: string; style: string };

export type ResultsData =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "ready"; view: ResultsView; techniqueName: string; videoUrl?: string; pro?: ProLine };

async function findPro(techniqueId: string, proId: string): Promise<ProLine | undefined> {
  const tech = techniqueIndex.find((t) => t.id === techniqueId);
  if (!tech) return undefined;
  const { pros, players } = await loadProsForCategory(tech.category);
  const pro = pros.find((p) => p.id === proId);
  const player = pro && players.find((p) => p.id === pro.playerId);
  return pro && player ? { name: player.name, style: pro.style } : undefined;
}

/** Loads the record, the previous score of the same technique, the clip and the closest pro. */
export function useResultsData(id: string, storeP: Promise<Store> | undefined): ResultsData {
  const [data, setData] = useState<ResultsData>({ kind: "loading" });

  useEffect(() => {
    if (!storeP) return;
    let live = true;
    let videoUrl: string | undefined;
    (async () => {
      const store = await storeP;
      const record = await store.analyses.get(id);
      if (!record) return live && setData({ kind: "missing" });
      const history = await store.analyses.list({ techniqueId: record.techniqueId });
      const previous = history[history.findIndex((r) => r.id === record.id) + 1];
      const view = toView(record, previous);
      if (!view) return live && setData({ kind: "missing" });
      const blob = record.videoId ? await store.videos.get(record.videoId) : undefined;
      const pro = view.matchedProId ? await findPro(record.techniqueId, view.matchedProId) : undefined;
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
  }, [id, storeP]);

  return data;
}
