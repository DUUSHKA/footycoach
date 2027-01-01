import { VideoPlayer } from "@/components/ui";
import type { Clip } from "./useClip";
import styles from "./compare.module.css";

function Slot({ clip }: { clip: Clip }) {
  if (clip.kind === "ready") return <VideoPlayer src={clip.url} markers={[]} />;
  if (clip.kind === "loading") return <div className={styles.clipEmpty} aria-hidden />;
  return (
    <p className={styles.clipEmpty}>
      {clip.kind === "imported" ? "No clip for imported sessions." : "This clip is no longer stored."}
    </p>
  );
}

/** Both clips side by side, or one line when there is nothing to play. */
export function ClipPair({ a, b }: { a: Clip; b: Clip }) {
  const loading = a.kind === "loading" || b.kind === "loading";
  if (a.kind !== "ready" && b.kind !== "ready") {
    return loading ? null : <p className={styles.noClips}>No clips stored for these sessions.</p>;
  }
  return (
    <div className={styles.clips}>
      <Slot clip={a} />
      <Slot clip={b} />
    </div>
  );
}
