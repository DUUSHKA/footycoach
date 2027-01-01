"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import styles from "./VideoPlayer.module.css";

export interface Marker {
  id: string;
  timeSec: number;
  label: string;
  kind: "contact" | "fix";
}

export interface VideoPlayerHandle {
  seekTo(sec: number): void;
  /** The underlying element, for capturing the current frame. */
  getVideoElement(): HTMLVideoElement | null;
}

interface VideoPlayerProps {
  src: string;
  markers: Marker[];
  durationSec?: number;
  ref?: Ref<VideoPlayerHandle>;
  /** Called with the clip length once the browser has read the metadata. */
  onDuration?: (sec: number) => void;
}

export function VideoPlayer({ src, markers, durationSec, ref, onDuration }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [metaDuration, setMetaDuration] = useState<number | null>(null);
  const duration = durationSec ?? metaDuration;

  function seekTo(sec: number) {
    if (videoRef.current) videoRef.current.currentTime = sec;
  }

  useImperativeHandle(ref, () => ({ seekTo, getVideoElement: () => videoRef.current }));

  const visible =
    duration && duration > 0 ? markers.filter((m) => m.timeSec >= 0 && m.timeSec <= duration) : [];

  return (
    <div className={styles.root}>
      <video
        ref={videoRef}
        className={styles.video}
        src={src}
        controls
        playsInline
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (!Number.isFinite(d)) return;
          setMetaDuration(d);
          onDuration?.(d);
        }}
      />
      {visible.length > 0 && duration ? (
        <div className={styles.track} role="group" aria-label="Timeline markers">
          {visible.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`${styles.marker} ${m.kind === "fix" ? styles.fix : styles.contact}`}
              style={{ "--pos": `${(m.timeSec / duration) * 100}%` } as React.CSSProperties}
              aria-label={m.label}
              title={m.label}
              onClick={() => seekTo(m.timeSec)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
