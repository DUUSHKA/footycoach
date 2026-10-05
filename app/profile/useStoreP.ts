"use client";

import { useEffect, useState } from "react";
import { getStore, type Store } from "@/lib/store/store";

/**
 * Resolves the store promise after mount, so getStore() never runs during server rendering.
 * `failed` turns true if the store cannot be opened (IndexedDB unavailable, private mode).
 */
export function useStoreP(injected?: Promise<Store>): { storeP: Promise<Store> | undefined; failed: boolean } {
  const [storeP, setStoreP] = useState(injected);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const p = injected ?? getStore();
    p.then(
      () => live && setStoreP(p),
      (err) => {
        console.error(err);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [injected]);
  return { storeP, failed };
}

export const STORAGE_UNAVAILABLE = "Storage isn't available in this browser.";
