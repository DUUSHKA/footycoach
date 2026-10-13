"use client";

import { useEffect, useState } from "react";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";

export type Clip = { kind: "loading" } | { kind: "ready"; url: string } | { kind: "gone" } | { kind: "imported" };

/** The stored clip of a session as an object URL, revoked when the session changes or the view unmounts. */
export function useClip(storeP: Promise<Store> | undefined, record: AnalysisRecord): Clip {
  const [loaded, setLoaded] = useState<{ id: string; clip: Clip } | undefined>();
  const { id, videoId, legacy } = record;

  useEffect(() => {
    if (!storeP || legacy) return;
    let live = true;
    let url: string | undefined;
    (async () => {
      const blob = videoId ? await (await storeP).videos.get(videoId) : undefined;
      if (!live) return;
      if (blob) url = URL.createObjectURL(blob);
      setLoaded({ id, clip: url ? { kind: "ready", url } : { kind: "gone" } });
    })().catch((err) => {
      console.error(err);
      if (live) setLoaded({ id, clip: { kind: "gone" } });
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [storeP, id, videoId, legacy]);

  if (legacy) return { kind: "imported" };
  return loaded?.id === id ? loaded.clip : { kind: "loading" };
}
