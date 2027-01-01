"use client";

import { useRef, useState, type ReactNode } from "react";
import { ScoreDisplay, type VideoPlayerHandle } from "@/components/ui";
import { buildMarkers, fixSeekTime } from "@/lib/results/markers";
import type { Store } from "@/lib/store/store";
import type { ResultsView } from "@/lib/results/view";
import styles from "./results.module.css";
import { AllFixes } from "./sections/AllFixes";
import { BodyMechanics } from "./sections/BodyMechanics";
import { ClosestPro } from "./sections/ClosestPro";
import { DiagramSection } from "./diagram/DiagramSection";
import { DrillPath } from "./sections/DrillPath";
import { FixFirst } from "./sections/FixFirst";
import { PhaseTiming } from "./sections/PhaseTiming";
import { RefilmCard } from "./sections/RefilmCard";
import { MissingClip, Replay } from "./sections/Replay";
import { NewBadges } from "./sections/NewBadges";
import { ReplayMoments } from "./sections/ReplayMoments";
import { ScoreNotes } from "./sections/ScoreNotes";
import type { ProLine } from "./useResultsData";

type Props = { view: ResultsView; techniqueName: string; videoUrl?: string; pro?: ProLine; badges?: string; coach?: ReactNode; storeP?: Promise<Store> };

export function ResultsBody({ view, techniqueName, videoUrl, pro, badges, coach, storeP }: Props) {
  const [showAnyway, setShowAnyway] = useState(false);
  const [duration, setDuration] = useState<number>();
  const player = useRef<VideoPlayerHandle>(null);
  const legacy = view.status === "legacy";
  const hidden = view.refilm !== undefined && !showAnyway;
  const { detail } = view;
  const first = view.fixes[0];
  // Jump buttons only when there is a clip, its length is known and the timestamp fits it.
  const seekable = (timestamp: string) => (videoUrl ? fixSeekTime(timestamp, duration) : null);
  const seek = (sec: number) => player.current?.seekTo(sec);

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
            deltaNote="since last time"
            confidence={view.confidence}
            size="hero"
          />
          <NewBadges ids={badges} />
          {detail ? <ScoreNotes detail={detail} /> : null}
          {first ? <FixFirst fix={first} seekSec={seekable(first.timestamp)} onShow={seek} /> : null}
          {pro ? <ClosestPro pro={pro} /> : null}
          {legacy ? null : <MissingClip src={videoUrl} />}
          <div>
            {detail ? <ReplayMoments cues={detail.replayCues} seekable={seekable} onSeek={seek} /> : null}
            <PhaseTiming phases={view.phases} detail={detail} />
            <AllFixes view={view} proName={pro?.short} />
            {detail ? <BodyMechanics mechanics={detail.bodyMechanics} measured={view.measurements} /> : null}
            {legacy ? null : <DrillPath view={view} />}
            {videoUrl && pro && view.matchedProId && !legacy ? (
              <DiagramSection
                playerRef={player}
                techniqueId={view.techniqueId}
                proId={view.matchedProId}
                proName={pro.short}
                storeP={storeP}
                phaseScores={Object.fromEntries(view.phases.map((p) => [p.name, p.score]))}
              />
            ) : null}
          </div>
          {legacy ? null : coach}
        </>
      )}
    </div>
  );
}
