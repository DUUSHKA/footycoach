"use client";

import { useMemo } from "react";
import { LEVEL_LABELS } from "@/lib/progress/labels";
import { levelBanner, moveLevel, stayLevel } from "@/lib/progress/levelRec";
import { scored } from "@/lib/progress/score";
import { techniqueStats } from "@/lib/progress/stats";
import { useHistory, useProfile } from "@/lib/store/hooks";
import type { ProfileInput, Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE } from "@/lib/store/useStoreP";
import { CategoryTabs } from "./CategoryTabs";
import { LevelBanner } from "./LevelBanner";
import styles from "./train.module.css";

export function TrainHub({ storeP }: { storeP?: Promise<Store> }) {
  const { profile, loading: profileLoading, failed, save } = useProfile(storeP);
  const { items, loading: historyLoading } = useHistory(undefined, storeP);
  const stats = useMemo(() => techniqueStats(items), [items]);
  const sessions = useMemo(() => scored(items).length, [items]);
  const loading = profileLoading || historyLoading;
  const rec = loading ? null : levelBanner(items, profile);

  const apply = (input: ProfileInput) => {
    save(input).catch((err) => console.error(err));
  };

  const name = profile?.name.trim() || "Player";
  const level = LEVEL_LABELS[profile?.level ?? "intermediate"];
  return (
    <>
      {failed ? <p role="alert">{STORAGE_UNAVAILABLE}</p> : null}
      {loading || failed ? null : (
        <p className={styles.summary}>{`${name} · ${level} · ${sessions} ${sessions === 1 ? "session" : "sessions"}`}</p>
      )}
      {rec && profile ? (
        <LevelBanner
          current={profile.level}
          rec={rec}
          onMove={() => apply(moveLevel(profile, rec.to, new Date().toISOString()))}
          onStay={() => apply(stayLevel(profile, new Date().toISOString()))}
        />
      ) : null}
      <CategoryTabs stats={stats} />
    </>
  );
}
