"use client";

import { useState, type RefObject } from "react";
import { Button, Section, type VideoPlayerHandle } from "@/components/ui";
import { sendDiagram } from "@/lib/coach/sendDiagram";
import type { Diagram } from "@/lib/engine/chat/diagram";
import { logCrash } from "@/lib/store/crashLog";
import type { Store } from "@/lib/store/store";
import { captureFrame, type CapturedFrame } from "@/lib/video/captureFrame";
import { DiagramCard } from "./DiagramCard";
import styles from "./diagram.module.css";

type Props = {
  playerRef: RefObject<VideoPlayerHandle | null>;
  techniqueId: string;
  proId: string;
  proName: string;
  phaseScores: Record<string, number>;
  storeP?: Promise<Store>;
};

const CAPTURE_FAILED = "Couldn't capture this frame.";

/** Collapsed "Compare with <pro>": capture a frame of the clip, then ask /api/diagram for a six-checkpoint card. */
export function DiagramSection({ playerRef, techniqueId, proId, proName, phaseScores, storeP }: Props) {
  const [frame, setFrame] = useState<CapturedFrame | null>(null);
  const [card, setCard] = useState<Diagram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function capture() {
    const video = playerRef.current?.getVideoElement();
    const shot = video ? await captureFrame(video) : null;
    if (!shot) {
      setError(CAPTURE_FAILED);
      void logCrash(storeP, "diagram", CAPTURE_FAILED); // best effort; never blocks the UI
      return;
    }
    setFrame(shot);
    setCard(null);
    setError(null);
  }

  async function compare() {
    if (!frame || busy) return;
    setBusy(true);
    setError(null);
    const res = await sendDiagram({ techniqueId, proId, phaseScores, image: { mediaType: "image/jpeg", base64: frame.base64 } });
    setBusy(false);
    if (res.ok) setCard(res.diagram);
    else {
      setError(res.message);
      // Best effort and after the button is usable again, so a slow log write can't hold the UI.
      void logCrash(storeP, "diagram", res.status ? `${res.message} (status ${res.status})` : res.message);
    }
  }

  return (
    <Section title={`Compare with ${proName}`}>
      <div className={styles.stack}>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => void capture()} disabled={busy}>
            Capture this frame
          </Button>
          <Button variant="secondary" onClick={() => void compare()} disabled={!frame || busy}>
            {`Compare with ${proName}`}
          </Button>
        </div>
        {frame ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local data URL, not an optimisable asset
          <img className={styles.thumb} src={frame.dataUrl} alt="Captured frame" />
        ) : null}
        {busy ? (
          <p className={styles.status} role="status">
            Comparing…
          </p>
        ) : null}
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {card ? <DiagramCard card={card} /> : null}
      </div>
    </Section>
  );
}
