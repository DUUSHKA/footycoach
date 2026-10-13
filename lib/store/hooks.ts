"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProfileInput, Store } from "./store";
import type { AnalysisRecord, BadgeRecord, Profile } from "./types";
import { useStoreP } from "./useStoreP";

export { STORAGE_UNAVAILABLE, useStoreP } from "./useStoreP";

// Every hook takes an optional store promise (tests inject one). When omitted, the store is
// opened after mount via useStoreP, so nothing touches IndexedDB during server rendering.
// "No store yet" counts as loading; `failed` is true when the store cannot be opened.

export function useProfile(injected?: Promise<Store>) {
  const { storeP, failed } = useStoreP(injected);
  const [profile, setProfile] = useState<Profile | undefined>();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!storeP) return;
    let live = true;
    storeP
      .then((s) => s.profile.get())
      .then((p) => live && setProfile(p))
      .catch(() => undefined)
      .finally(() => live && setDone(true));
    return () => {
      live = false;
    };
  }, [storeP]);

  const save = useCallback(
    async (p: ProfileInput) => {
      if (!storeP) throw new Error("Store is not ready");
      const saved = await (await storeP).profile.set(p);
      setProfile(saved);
    },
    [storeP],
  );

  return { profile, loading: !failed && !done, failed, save };
}

export function useHistory(techniqueId?: string, injected?: Promise<Store>) {
  const { storeP, failed } = useStoreP(injected);
  const [items, setItems] = useState<AnalysisRecord[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | undefined>();
  const key = techniqueId ?? "";

  useEffect(() => {
    if (!storeP) return;
    let live = true;
    storeP
      .then((s) => s.analyses.list({ techniqueId }))
      .then((r) => live && setItems(r))
      .catch(() => undefined)
      .finally(() => live && setLoadedKey(key));
    return () => {
      live = false;
    };
  }, [storeP, techniqueId, key]);

  return { items, loading: !failed && loadedKey !== key, failed };
}

export function useBadges(injected?: Promise<Store>) {
  const { storeP, failed } = useStoreP(injected);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!storeP) return;
    let live = true;
    storeP
      .then((s) => s.badges.list())
      .then((b) => live && setBadges(b))
      .catch(() => undefined)
      .finally(() => live && setDone(true));
    return () => {
      live = false;
    };
  }, [storeP]);

  return { badges, loading: !failed && !done, failed };
}

export function useStorageUsage(injected?: Promise<Store>) {
  const { storeP, failed } = useStoreP(injected);
  const [usage, setUsage] = useState({ bytes: 0, count: 0 });
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!storeP) return;
    let live = true;
    storeP
      .then((s) => s.videos.usage())
      .then((u) => live && setUsage(u))
      .catch(() => undefined)
      .finally(() => live && setDone(true));
    return () => {
      live = false;
    };
  }, [storeP]);

  return { ...usage, loading: !failed && !done, failed };
}
