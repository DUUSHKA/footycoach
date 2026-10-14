"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { cardFilename, cardModel } from "@/lib/share/cardModel";
import { renderCardBlob, shareOrSave } from "@/lib/share/shareImage";
import type { Store } from "@/lib/store/store";
import type { AnalysisRecord } from "@/lib/store/types";
import styles from "./results.module.css";

type Props = { record: AnalysisRecord; proName?: string; storeP?: Promise<Store> };
type Prepared = { record: AnalysisRecord; proName?: string; blob?: Blob; filename: string; title: string; failed?: true };

async function logCrash(storeP: Promise<Store> | undefined, err: unknown) {
  try {
    await (await storeP)?.crashLog.add("share", err instanceof Error ? err.message : String(err));
  } catch {
    // The crash log is best effort; the user already sees the error.
  }
}

/**
 * Secondary "Share" for an ok single or consistency result; renders nothing for anything else.
 * The card is rendered ahead of the click so the click can call navigator.share synchronously
 * (mobile browsers drop the user gesture across awaits).
 */
export function ShareButton({ record, proName, storeP }: Props) {
  const [prepared, setPrepared] = useState<Prepared>();
  const [saved, setSaved] = useState<string>();
  const live = useRef(true);
  const shareable = cardModel(record, undefined, proName) !== null;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (!shareable) return;
    let current = true;
    const base = { record, proName, filename: cardFilename(record), title: "" };
    (async () => {
      try {
        await document.fonts?.ready;
      } catch {
        // Fonts are best effort; the fallback stack still draws.
      }
      try {
        const profile = await (await storeP)?.profile.get().catch(() => undefined);
        const model = cardModel(record, profile, proName);
        if (!model) return;
        const blob = await renderCardBlob(model);
        if (current) setPrepared({ ...base, blob, title: `${model.technique} on FootyCoach` });
      } catch (err) {
        if (current) setPrepared({ ...base, failed: true });
        await logCrash(storeP, err);
      }
    })();
    return () => {
      current = false;
    };
  }, [record, proName, storeP, shareable]);

  if (!shareable) return null;
  const ready = prepared && prepared.record === record && prepared.proName === proName ? prepared : undefined;

  function share() {
    if (!ready?.blob) return;
    setSaved(undefined);
    // No awaits before shareOrSave reaches navigator.share.
    const { filename } = ready;
    shareOrSave(ready.blob, filename, ready.title).then(
      (result) => {
        if (live.current && result === "saved") setSaved(`Saved ${filename}`);
      },
      () => undefined,
    );
  }

  const status = ready?.failed ? "Couldn't create the image." : saved;
  return (
    <div className={styles.share}>
      <Button variant="secondary" onClick={share} disabled={!ready?.blob}>
        {ready ? "Share" : "Preparing…"}
      </Button>
      {status ? <p role="status">{status}</p> : null}
    </div>
  );
}
