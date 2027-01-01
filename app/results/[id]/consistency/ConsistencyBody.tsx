"use client";

import { useRef, useState, type ReactNode } from "react";
import { Card, ScoreDisplay, type VideoPlayerHandle } from "@/components/ui";
import type { ConsistencyView } from "@/lib/results/consistencyView";
import { buildRepMarkers, fixSeekTime } from "@/lib/results/markers";
import styles from "../results.module.css";
import { FixFirst } from "../sections/FixFirst";
import { NewBadges } from "../sections/NewBadges";
import { RefilmCard } from "../sections/RefilmCard";
import { MissingClip, Replay } from "../sections/Replay";
import shared from "../sections/sections.module.css";
import own from "./consistency.module.css";
import { DrillCard, VariesSolid } from "./ConsistencySections";
import { RepList } from "./RepList";

type Props = { view: ConsistencyView; techniqueName: string; videoUrl?: string; badges?: string; coach?: ReactNode };

export function ConsistencyBody({ view, techniqueName, videoUrl, badges, coach }: Props) {
  const [showAnyway, setShowAnyway] = useState(false);
  const [duration, setDuration] = useState<number>();
  const player = useRef<VideoPlayerHandle>(null);
  const hidden = view.refilm !== undefined && !showAnyway;
  // Jump buttons only when there is a clip, its length is known and the start time fits it.
  const seekable = (timestamp: string) => (videoUrl ? fixSeekTime(timestamp, duration) : null);
  const seek = (sec: number) => player.current?.seekTo(sec);

  return (
    <div className={styles.results}>
      <h1 className={styles.heading}>{techniqueName}</h1>
      {view.refilm ? (
        <RefilmCard
          techniqueId={view.techniqueId}
          mode="consistency"
          refilm={view.refilm}
          onShowAnyway={showAnyway ? undefined : () => setShowAnyway(true)}
        />
      ) : null}
      {hidden ? null : (
        <>
          <Replay
            src={videoUrl}
            markers={buildRepMarkers(view.reps, duration)}
            playerRef={player}
            onDuration={setDuration}
          />
          <div className={own.score}>
            <ScoreDisplay score={view.score} label="Session score" delta={view.delta} deltaNote="since last time" confidence={view.confidence} size="hero" />
            <p className={shared.text}>{`Consistency ${view.consistency} · ${view.rating}`}</p>
            <NewBadges ids={badges} />
            <p className={shared.muted}>{`${view.repsDetected} ${view.repsDetected === 1 ? "rep" : "reps"} detected`}</p>
            <p className={shared.muted}>{view.confidenceReason}</p>
            <MissingClip src={videoUrl} />
          </div>
          {view.fix ? (
            <FixFirst fix={view.fix} seekSec={view.fixAt ? seekable(view.fixAt) : null} onShow={seek} />
          ) : null}
          <DrillCard drill={view.drill} nextStep={view.nextStep} />
          <Card>
            <div className={shared.stack}>
              <h2 className={shared.title}>Coach&apos;s verdict</h2>
              <p className={shared.text}>{view.coachVerdict}</p>
              <p className={shared.text}>{view.varianceAnalysis}</p>
            </div>
          </Card>
          <RepList reps={view.reps} seekable={seekable} onSeek={seek} />
          <div>
            <VariesSolid varies={view.whatVaries} solid={view.whatStaysSolid} />
          </div>
          {coach}
        </>
      )}
    </div>
  );
}
