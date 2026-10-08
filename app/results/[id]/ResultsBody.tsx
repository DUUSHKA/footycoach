"use client";

import { useRef, useState } from "react";
import { ScoreDisplay, type VideoPlayerHandle } from "@/components/ui";
import { buildMarkers, fixSeekTime } from "@/lib/results/markers";
import type { ResultsView } from "@/lib/results/view";
import styles from "./results.module.css";
import { AllFixes } from "./sections/AllFixes";
import { ClosestPro } from "./sections/ClosestPro";
import { DrillPath } from "./sections/DrillPath";
import { FixFirst } from "./sections/FixFirst";
import { Mechanics } from "./sections/Mechanics";
import { PhaseScores } from "./sections/PhaseScores";
import { RefilmCard } from "./sections/RefilmCard";
import { Replay } from "./sections/Replay";
import type { ProLine } from "./useResultsData";

type Props = { view: ResultsView; techniqueName: string; videoUrl?: string; pro?: ProLine };

export function ResultsBody({ view, techniqueName, videoUrl, pro }: Props) {
  const [showAnyway, setShowAnyway] = useState(false);
  const [duration, setDuration] = useState<number>();
  const player = useRef<VideoPlayerHandle>(null);
  const legacy = view.status === "legacy";
  const hidden = view.refilm !== undefined && !showAnyway;
  const first = view.fixes[0];
  const seekSec = first && videoUrl ? fixSeekTime(first.timestamp, duration) : null;

  return (
    <div className={styles.results}>
      <h1 className={styles.heading}>{techniqueName}</h1>
      {view.refilm ? (
        <RefilmCard
          techniqueId={view.techniqueId}
          refilm={view.refilm}
          onShowAnyway={showAnyway ? undefined : () => setShowAnyway(true)}
        />
      ) : null}
      {hidden ? null : (
        <>
          {legacy ? null : (
            <Replay
              src={videoUrl}
              markers={buildMarkers({ contactAt: view.contactAt ?? "", improvements: view.fixes }, duration)}
              playerRef={player}
              onDuration={setDuration}
            />
          )}
          <ScoreDisplay
            score={view.score}
            label={`${view.levelLabel} level`}
            delta={view.delta}
            confidence={view.confidence}
          />
          {first ? (
            <FixFirst fix={first} seekSec={seekSec} onShow={(sec) => player.current?.seekTo(sec)} />
          ) : null}
          {pro ? <ClosestPro pro={pro} /> : null}
          <div>
            <PhaseScores phases={view.phases} />
            <AllFixes view={view} />
            {view.measurements ? <Mechanics rows={view.measurements} /> : null}
            {legacy ? null : <DrillPath view={view} />}
          </div>
        </>
      )}
    </div>
  );
}
