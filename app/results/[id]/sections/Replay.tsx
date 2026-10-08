import type { RefObject } from "react";
import { VideoPlayer, type Marker, type VideoPlayerHandle } from "@/components/ui";
import styles from "./sections.module.css";

type Props = {
  src?: string;
  markers: Marker[];
  playerRef: RefObject<VideoPlayerHandle | null>;
  onDuration: (sec: number) => void;
};

export function Replay({ src, markers, playerRef, onDuration }: Props) {
  if (!src) return <p className={styles.muted}>This clip is no longer stored.</p>;
  return <VideoPlayer ref={playerRef} src={src} markers={markers} onDuration={onDuration} />;
}
