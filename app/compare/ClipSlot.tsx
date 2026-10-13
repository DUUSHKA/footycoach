import { VideoPlayer } from "@/components/ui";
import type { Clip } from "./useClip";
import styles from "./compare.module.css";

export function ClipSlot({ clip }: { clip: Clip }) {
  if (clip.kind === "ready") return <VideoPlayer src={clip.url} markers={[]} />;
  if (clip.kind === "loading") return <div className={styles.clipEmpty} aria-hidden />;
  return (
    <p className={styles.clipEmpty}>
      {clip.kind === "imported" ? "No clip for imported sessions." : "This clip is no longer stored."}
    </p>
  );
}
