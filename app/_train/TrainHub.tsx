"use client";

import { useMemo, useState } from "react";
import { SampleData } from "@/app/_sample/SampleData";
import { Button, Card } from "@/components/ui";
import { LEVEL_LABELS } from "@/lib/progress/labels";
import { levelBanner, moveLevel, stayLevel } from "@/lib/progress/levelRec";
import { scored } from "@/lib/progress/score";
import { techniqueStats } from "@/lib/progress/stats";
import { useHistory, useProfile } from "@/lib/store/hooks";
import type { ProfileInput, Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import { CategoryTabs } from "./CategoryTabs";
import { LatestResult } from "./LatestResult";
import { LevelBanner } from "./LevelBanner";
import { TodaysPlan } from "./TodaysPlan";
import styles from "./train.module.css";

type Props = { storeP?: Promise<Store>; now?: Date };

/** Remounts after the sample data loads, so every hook reads the store again. */
export function TrainHub(props: Props) {
  const [version, setVersion] = useState(0);
  return <Hub key={version} {...props} onSampleLoaded={() => setVersion((v) => v + 1)} />;
}

function Hub({ storeP, now, onSampleLoaded }: Props & { onSampleLoaded: () => void }) {
  const { profile, loading: profileLoading, failed, save } = useProfile(storeP);
  const { items, loading: historyLoading } = useHistory(undefined, storeP);
  const stats = useMemo(() => techniqueStats(items), [items]);
  const sessions = useMemo(() => scored(items).length, [items]);
  const loading = profileLoading || historyLoading;
  const rec = loading ? null : levelBanner(items, profile);

  const { storeP: readyP } = useStoreP(storeP);
  const [saveFailed, setSaveFailed] = useState(false);

  const apply = (input: ProfileInput) => {
    setSaveFailed(false);
    save(input).catch(async (err) => {
      console.error(err);
      setSaveFailed(true);
      await (await readyP)?.crashLog.add("train", `Updating the level failed (${String(err)})`).catch(() => {});
    });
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
          error={saveFailed ? "Couldn't update your level." : undefined}
          rec={rec}
          onMove={() => apply(moveLevel(profile, rec.to, new Date().toISOString()))}
          onStay={() => apply(stayLevel(profile, new Date().toISOString()))}
        />
      ) : null}
      <div className={styles.actions}>
        <Button href="/analyze" fullWidth>
          Analyse a clip
        </Button>
        <div className={styles.more}>
          <Button variant="secondary" href="/analyze?mode=sequence" fullWidth>
            Film a sequence
          </Button>
          <Button variant="secondary" href="/analyze?mode=shot" fullWidth>
            Analyse a shot
          </Button>
        </div>
      </div>
      {loading || failed ? null : <LatestResult items={items} now={now ?? new Date()} />}
      {loading || failed || items.length === 0 ? null : (
        <TodaysPlan items={items} profile={profile} now={now ?? new Date()} />
      )}
      {loading || failed || items.length > 0 ? null : (
        <Card>
          <h2 className={styles.emptyHeading}>No sessions yet</h2>
          <p className={styles.emptyText}>
            Film one rep of a technique. You&apos;ll get a score, the first thing to fix and a drill for it.
          </p>
          <SampleData storeP={storeP} onLoaded={onSampleLoaded} />
        </Card>
      )}
      <CategoryTabs stats={stats} />
    </>
  );
}
