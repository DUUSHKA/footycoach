"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { logCrash } from "@/lib/store/crashLog";
import type { Store } from "@/lib/store/store";
import styles from "./results.module.css";

type Props = {
  id: string;
  techniqueId: string;
  storeP?: Promise<Store>;
  onAsking?: (asking: boolean) => void;
  /** Where to go after deleting; defaults to the technique page. */
  doneHref?: string;
};

/**
 * Secondary "Delete this session" button with an inline confirm. While the confirm is open, Delete is the
 * only emphasised action: `onAsking` lets the screen demote other primaries (the coach Send button).
 */
export function DeleteSession({ id, techniqueId, storeP, onAsking, doneHref }: Props) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // Focus moves to Cancel when the confirm opens and back to the opener when it closes.
  useEffect(() => {
    if (asking) cancelRef.current?.focus();
    else if (wasAsking.current) openRef.current?.focus();
    wasAsking.current = asking;
    onAsking?.(asking);
  }, [asking, onAsking]);

  async function remove() {
    if (!storeP) return;
    setBusy(true);
    setFailed(false);
    try {
      const store = await storeP;
      await store.analyses.remove(id);
      router.push(doneHref ?? `/technique/${techniqueId}`);
    } catch (err) {
      console.error(err);
      setFailed(true);
      setBusy(false);
      await logCrash(storeP, "delete-session", err);
    }
  }

  if (!asking) {
    return (
      <div className={styles.delete}>
        <Button ref={openRef} variant="quiet" fullWidth onClick={() => setAsking(true)}>
          Delete this session
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.delete} role="group" aria-label="Confirm delete">
      <p className={styles.deleteText}>Delete this session? This can&apos;t be undone.</p>
      {failed ? <p role="alert">Couldn&apos;t delete the session.</p> : null}
      <div className={styles.deleteActions}>
        <Button variant="danger" onClick={remove} disabled={busy}>
          Delete
        </Button>
        <Button ref={cancelRef} variant="ghost" onClick={() => setAsking(false)} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
