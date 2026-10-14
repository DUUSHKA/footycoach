"use client";

import Link from "next/link";
import { useState } from "react";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import { CoachChat } from "./coach/CoachChat";
import { DeleteSession } from "./DeleteSession";
import { ConsistencyBody } from "./consistency/ConsistencyBody";
import { ResultsBody } from "./ResultsBody";
import { SequenceBody } from "./sequence/SequenceBody";
import { ShotBody } from "./shot/ShotBody";
import styles from "./results.module.css";
import { ShareButton } from "./ShareButton";
import { useResultsData, type LoadPros } from "./useResultsData";

type Props = { id: string; storeP?: Promise<Store>; loadPros?: LoadPros; badges?: string };

export function ResultsView({ id, storeP: injected, loadPros, badges }: Props) {
  const { storeP, failed } = useStoreP(injected);
  const data = useResultsData(id, storeP, loadPros);
  const [deleting, setDeleting] = useState(false);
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
  if (data.mode === "sequence") {
    // No coach chat, share card or diagram for sequence results in this phase.
    return (
      <>
        <SequenceBody view={data.view} techniqueName={data.techniqueName} videoUrl={data.videoUrl} badges={badges} />
        <DeleteSession id={id} techniqueId={data.view.techniqueId} storeP={storeP} doneHref="/progress" />
      </>
    );
  }
  if (data.mode === "shot") {
    // Like sequence results: no coach chat, share card or diagram.
    return (
      <>
        <ShotBody key={data.record.id} record={data.record} techniqueName={data.techniqueName} videoUrl={data.videoUrl} badges={badges} storeP={storeP} />
        <DeleteSession id={id} techniqueId={data.view.techniqueId} storeP={storeP} doneHref="/progress" />
      </>
    );
  }
  const coach =
    data.outcome === undefined ? undefined : (
      <CoachChat
        mode={data.mode}
        techniqueId={data.view.techniqueId}
        outcome={data.outcome}
        proName={data.pro?.short}
        sendVariant={data.view.refilm || deleting ? "secondary" : "primary"}
        storeP={storeP}
      />
    );
  const body =
    data.mode === "consistency" ? (
      <ConsistencyBody view={data.view} techniqueName={data.techniqueName} videoUrl={data.videoUrl} badges={badges} coach={coach} />
    ) : (
      <ResultsBody view={data.view} techniqueName={data.techniqueName} videoUrl={data.videoUrl} pro={data.pro} badges={badges} coach={coach} storeP={storeP} />
    );
  return (
    <>
      {body}
      <ShareButton record={data.record} proName={data.pro?.short} storeP={storeP} />
      <DeleteSession id={id} techniqueId={data.view.techniqueId} storeP={storeP} onAsking={setDeleting} />
    </>
  );
}
