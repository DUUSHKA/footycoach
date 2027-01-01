"use client";

import { useRef, useState } from "react";
import { Card, ScoreDisplay, type VideoPlayerHandle } from "@/components/ui";
import { buildSequenceMarkers, techniqueStart, type SequenceTechniqueView, type SequenceView } from "@/lib/results/sequenceView";
import styles from "../results.module.css";
import { NewBadges } from "../sections/NewBadges";
import { RefilmCard } from "../sections/RefilmCard";
import { MissingClip, Replay } from "../sections/Replay";
import shared from "../sections/sections.module.css";
import { StrengthsImprove, Transitions } from "./SequenceSections";
import own from "./sequence.module.css";
import { TechniqueList } from "./TechniqueList";

type Props = { view: SequenceView; techniqueName: string; videoUrl?: string; badges?: string };

export function SequenceBody({ view, techniqueName, videoUrl, badges }: Props) {
  const [showAnyway, setShowAnyway] = useState(false);
  const [duration, setDuration] = useState<number>();
  const player = useRef<VideoPlayerHandle>(null);
  const hidden = view.refilm !== undefined && !showAnyway;
  // Jump buttons only when there is a clip, its length is known and the technique's times fit it.
  const seekable = (t: SequenceTechniqueView) =>
    videoUrl && duration !== undefined ? techniqueStart(t, duration) : null;
  const seek = (sec: number) => player.current?.seekTo(sec);

  return (
    <div className={styles.results}>
      <h1 className={styles.heading}>{techniqueName}</h1>
      {view.refilm ? (
        <RefilmCard
          techniqueId={view.techniqueId}
          mode="sequence"
          refilm={view.refilm}
          onShowAnyway={showAnyway ? undefined : () => setShowAnyway(true)}
        />
      ) : null}
      {hidden ? null : (
        <>
          <Replay
            src={videoUrl}
            markers={duration === undefined ? [] : buildSequenceMarkers(view.techniques, duration)}
            playerRef={player}
            onDuration={setDuration}
          />
          <div className={own.score}>
            <ScoreDisplay score={view.score} label={view.rating} confidence={view.confidence} size="hero" />
            <NewBadges ids={badges} />
            <p className={shared.muted}>{view.confidenceReason}</p>
            <MissingClip src={videoUrl} />
          </div>
          <Card>
            <div className={shared.stack}>
              <h2 className={shared.title}>Coach&apos;s summary</h2>
              <p className={shared.text}>{view.coachSummary}</p>
              <p className={shared.text}>{view.flowAnalysis}</p>
            </div>
          </Card>
          <TechniqueList techniques={view.techniques} seekable={seekable} onSeek={seek} />
          <Transitions transitions={view.transitions} />
          <StrengthsImprove strengths={view.strengths} improvements={view.improvements} />
        </>
      )}
    </div>
  );
}
