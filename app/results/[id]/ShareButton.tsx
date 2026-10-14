"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { cardFilename, cardModel } from "@/lib/share/cardModel";
import { renderCardBlob, shareOrSave } from "@/lib/share/shareImage";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import styles from "./results.module.css";

type Props = { record: AnalysisRecord; proName?: string; storeP?: Promise<Store> };

/** Secondary "Share" for an ok single or consistency result; renders nothing for anything else. */
export function ShareButton({ record, proName, storeP }: Props) {
  const [status, setStatus] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (!cardModel(record, undefined, proName)) return null;

  async function share() {
    setBusy(true);
    setStatus(undefined);
    try {
      // The card shows the real profile name and level, read when sharing.
      const profile = await (await storeP)?.profile.get().catch(() => undefined);
      const model = cardModel(record, profile, proName);
      if (!model) return;
      const filename = cardFilename(record);
      const blob = await renderCardBlob(model);
      if ((await shareOrSave(blob, filename, `${model.technique} on FootyCoach`)) === "saved") {
        setStatus(`Saved ${filename}`);
      }
    } catch (err) {
      setStatus("Couldn't create the image.");
      try {
        await (await storeP)?.crashLog.add("share", err instanceof Error ? err.message : String(err));
      } catch {
        // The crash log is best effort; the user already sees the error.
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.share}>
      <Button variant="secondary" onClick={share} disabled={busy}>
        Share
      </Button>
      {status ? <p role="status">{status}</p> : null}
    </div>
  );
}
