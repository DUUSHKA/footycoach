"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { importAll } from "@/lib/store/backup";
import type { Store } from "@/lib/store/store";
import { useStoreP } from "@/lib/store/useStoreP";
import styles from "./sample.module.css";

/** Offered only while there are no sessions, so made-up results never mix with real ones by accident. */
export function SampleData({ storeP, onLoaded }: { storeP?: Promise<Store>; onLoaded: () => void }) {
  const { storeP: readyP } = useStoreP(storeP);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    if (!readyP || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { default: sample } = await import("@/examples/sample-data.json");
      const res = await importAll(await readyP, sample);
      if (res.ok) return onLoaded();
      setFailed(true);
    } catch (err) {
      console.error(err);
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <div className={styles.sample}>
      <p>Just looking around? Fill the app with made-up results.</p>
      <Button variant="secondary" onClick={load} disabled={busy || !readyP} fullWidth>
        Load sample data
      </Button>
      {failed ? <p role="alert">Couldn&apos;t load the sample data. Try again.</p> : null}
    </div>
  );
}
