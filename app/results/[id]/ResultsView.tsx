"use client";

import Link from "next/link";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import { ResultsBody } from "./ResultsBody";
import styles from "./results.module.css";
import { useResultsData } from "./useResultsData";

export function ResultsView({ id, storeP: injected }: { id: string; storeP?: Promise<Store> }) {
  const { storeP, failed } = useStoreP(injected);
  const data = useResultsData(id, storeP);
  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (data.kind === "loading") return null;
  if (data.kind === "missing") {
    return (
      <div className={styles.missing}>
        <p>This analysis doesn&apos;t exist.</p>
        <Link href="/">Go home</Link>
      </div>
    );
  }
  return <ResultsBody view={data.view} techniqueName={data.techniqueName} videoUrl={data.videoUrl} pro={data.pro} />;
}
