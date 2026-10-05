"use client";

import { useCallback, useEffect, useState } from "react";
import { getStore, type ProfileInput, type Store } from "./store";
import type { AnalysisRecord, Profile } from "./types";

type StoreSource = Promise<Store>;

export function useProfile(storeP: StoreSource = getStore()) {
  const [profile, setProfile] = useState<Profile | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    storeP
      .then((s) => s.profile.get())
      .then((p) => live && setProfile(p))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [storeP]);

  const save = useCallback(
    async (p: ProfileInput) => {
      const saved = await (await storeP).profile.set(p);
      setProfile(saved);
    },
    [storeP],
  );

  return { profile, loading, save };
}

export function useHistory(techniqueId?: string, storeP: StoreSource = getStore()) {
  const [items, setItems] = useState<AnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    storeP
      .then((s) => s.analyses.list({ techniqueId }))
      .then((r) => live && setItems(r))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [storeP, techniqueId]);

  return { items, loading };
}

export function useStorageUsage() {
  // wired to Videos.usage in Task 9
  return { bytes: 0, count: 0, loading: false };
}
