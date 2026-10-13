"use client";

import Link from "next/link";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import { DeleteSession } from "./DeleteSession";
import { ConsistencyBody } from "./consistency/ConsistencyBody";
import { ResultsBody } from "./ResultsBody";
import styles from "./results.module.css";
import { useResultsData, type LoadPros } from "./useResultsData";

type Props = { id: string; storeP?: Promise<Store>; loadPros?: LoadPros; badges?: string };

export function ResultsView({ id, storeP: injected, loadPros, badges }: Props) {
  const { storeP, failed } = useStoreP(injected);
  const data = useResultsData(id, storeP, loadPros);
  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (data.kind === "loading") return null;
  if (data.kind === "missing") {
    return (
      <div className={styles.missing}>
        <p>This analysis doesn&apos;t exist.</p>
        <Link href="/">Back to Train</Link>
      </div>
    );
  }
  const body =
    data.mode === "consistency" ? (
      <ConsistencyBody view={data.view} techniqueName={data.techniqueName} videoUrl={data.videoUrl} badges={badges} />
    ) : (
      <ResultsBody view={data.view} techniqueName={data.techniqueName} videoUrl={data.videoUrl} pro={data.pro} badges={badges} />
    );
  return (
    <>
      {body}
      <DeleteSession id={id} techniqueId={data.view.techniqueId} storeP={storeP} />
    </>
  );
}
