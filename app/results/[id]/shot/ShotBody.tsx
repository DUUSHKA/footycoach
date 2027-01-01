"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Card, ScoreDisplay, type VideoPlayerHandle } from "@/components/ui";
import type { AnalysisOutcome } from "@/lib/engine/result";
import type { StoredShotResult } from "@/lib/engine/shot/result";
import { buildShotMarkers, correct, formatClock, toShotView, type ShotCorrection } from "@/lib/results/shotView";
import { logCrash } from "@/lib/store/crashLog";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import styles from "../results.module.css";
import { NewBadges } from "../sections/NewBadges";
import { RefilmCard } from "../sections/RefilmCard";
import { MissingClip, Replay } from "../sections/Replay";
import shared from "../sections/sections.module.css";
import { GoalGrid } from "./GoalGrid";
import own from "./shot.module.css";
import { KeeperList, ShotDetails, SpeedCard } from "./ShotSections";

type Outcome = AnalysisOutcome<StoredShotResult>;
type Props = { record: AnalysisRecord; techniqueName: string; videoUrl?: string; badges?: string; storeP?: Promise<Store> };

export function ShotBody({ record, techniqueName, videoUrl, badges, storeP }: Props) {
  const [outcome, setOutcome] = useState(record.result as Outcome);
  const [showAnyway, setShowAnyway] = useState(false);
  const [duration, setDuration] = useState<number>();
  const [saveFailed, setSaveFailed] = useState(false);
  const player = useRef<VideoPlayerHandle>(null);
  // Writes run one after another so the last correction is the one stored.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  // Recomputed through the same adapter (shotSpeed + keeperOutcomes) the first render used.
  const view = useMemo(() => toShotView({ ...record, result: outcome }), [record, outcome]);
  if (!view) return null;
  const hidden = view.refilm !== undefined && !showAnyway;

  function apply(patch: ShotCorrection | null) {
    const next = correct(outcome, patch);
    setOutcome(next);
    setSaveFailed(false);
    if (!storeP) return;
    saving.current = saving.current.then(async () => {
      try {
        await (await storeP).analyses.update(record.id, { result: next });
      } catch (err) {
        console.error(err);
        setSaveFailed(true);
        await logCrash(storeP, "shot-correction", err);
      }
    });
  }

  function setTimeHere(key: "contactTime" | "arrivalTime") {
    const video = player.current?.getVideoElement();
    // readyState 0 (HAVE_NOTHING): currentTime is meaningless, so don't record it.
    if (!video || video.readyState === 0) return;
    video.pause();
    apply({ [key]: formatClock(video.currentTime) });
  }

  return (
    <div className={styles.results}>
      <h1 className={styles.heading}>{techniqueName}</h1>
      {view.refilm ? (
        <RefilmCard
          techniqueId={view.techniqueId}
          mode="shot"
          refilm={view.refilm}
          onShowAnyway={showAnyway ? undefined : () => setShowAnyway(true)}
        />
      ) : null}
      {hidden ? null : (
        <>
          <Replay
            src={videoUrl}
            markers={duration === undefined ? [] : buildShotMarkers(view, duration)}
            playerRef={player}
            onDuration={setDuration}
          />
          {videoUrl ? (
            <div className={shared.actions}>
              <Button variant="secondary" onClick={() => setTimeHere("contactTime")}>
                Set contact here
              </Button>
              <Button variant="secondary" onClick={() => setTimeHere("arrivalTime")}>
                Set arrival here
              </Button>
            </div>
          ) : null}
          <ul className={own.meta} aria-label="Shot details">
            <li>{view.modeLabel}</li>
            <li>{view.distanceLabel}</li>
            <li>{view.shotType}</li>
          </ul>
          <Card>
            <div className={shared.stack}>
              <h2 className={shared.title}>Where the shot went</h2>
              <GoalGrid zone={view.zone} onPick={(zone) => apply({ zone })} />
              {view.zone === view.original.zone ? <p className={shared.muted}>{view.zoneEvidence}</p> : null}
              {view.corrected ? (
                <div className={shared.actions}>
                  <Button variant="ghost" onClick={() => apply(null)}>
                    Reset to the analysis
                  </Button>
                </div>
              ) : null}
              {saveFailed ? <p role="alert">Couldn&apos;t save your correction.</p> : null}
            </div>
          </Card>
          <SpeedCard speed={view.speed} />
          <KeeperList keepers={view.keepers} />
          <div className={own.score}>
            <ScoreDisplay score={view.quality} label="Shot quality" confidence={view.confidence} />
            <NewBadges ids={badges} />
            <p className={shared.muted}>{view.confidenceReason}</p>
            <p className={shared.text}>{view.summary}</p>
            <MissingClip src={videoUrl} />
          </div>
          <ShotDetails view={view} />
        </>
      )}
    </div>
  );
}
