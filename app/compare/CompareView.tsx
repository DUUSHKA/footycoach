"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { compareDetails, resolveSelection, type Selection } from "@/lib/progress/compare";
import { useHistory } from "@/lib/store/hooks";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import { ClipSlot } from "./ClipSlot";
import { Differences } from "./Differences";
import { Pickers, type Pick } from "./Pickers";
import { useClip } from "./useClip";
import styles from "./compare.module.css";

type Props = { technique?: string; mode?: string; a?: string; b?: string; storeP?: Promise<Store>; now?: Date };

function Body({ sel, storeP }: { sel: Selection; storeP?: Promise<Store> }) {
  const details = useMemo(() => compareDetails(sel.a.record, sel.b.record), [sel.a, sel.b]);
  const clipA = useClip(storeP, sel.a.record);
  const clipB = useClip(storeP, sel.b.record);
  return (
    <div className={styles.body}>
      <div className={styles.pair}>
        <ClipSlot clip={clipA} />
        <ClipSlot clip={clipB} />
      </div>
      <Differences d={details} a={sel.a.score} b={sel.b.score} />
    </div>
  );
}

export function CompareView({ technique, mode, a, b, storeP: injected, now }: Props) {
  const { storeP } = useStoreP(injected);
  const { items, loading, failed } = useHistory(undefined, injected);
  const [pick, setPick] = useState<Pick>({ technique, mode, a, b });
  const sel = useMemo(() => resolveSelection(items, pick), [items, pick]);

  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (loading) return null;
  if (!sel) {
    return (
      <div className={styles.empty}>
        <p>Compare needs at least two sessions of the same technique.</p>
        <Link href="/">Back to Train</Link>
      </div>
    );
  }
  return (
    <div className={styles.view}>
      <Pickers sel={sel} now={now ?? new Date()} onPick={setPick} />
      <Body sel={sel} storeP={storeP} />
    </div>
  );
}
