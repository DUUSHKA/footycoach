"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { Button, Card } from "@/components/ui";
import { exportAll, IMPORT_FAILED, importAll, isLegacyDump, NOT_A_BACKUP, type ImportResult } from "@/lib/store/backup";
import { useStorageUsage } from "@/lib/store/hooks";
import type { Store } from "@/lib/store/store";
import { requestPersistence, VIDEO_CAP_BYTES } from "@/lib/store/videos";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import styles from "./profile.module.css";

const mb = (bytes: number) => Math.round(bytes / 1_000_000).toLocaleString("en-US");
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function describe(res: ImportResult): string {
  if (!res.ok) return res.message;
  const { analyses, drills, badges } = res.added;
  if (analyses + drills + badges === 0) return "Nothing new to import.";
  return `Imported ${count(analyses, "analysis", "analyses")}, ${count(drills, "drill", "drills")}, ${count(badges, "badge", "badges")}.`;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type OnImported = (res: ImportResult) => void;

function Panel({ storeP, onImported }: { storeP: Promise<Store>; onImported?: OnImported }) {
  const { bytes } = useStorageUsage(storeP);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void requestPersistence().catch(() => undefined);
  }, []);

  const onExport = async () => {
    try {
      const data = await exportAll(await storeP);
      download(`footycoach-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
      setMessage("");
    } catch (err) {
      console.error(err);
      setMessage("Couldn't create the backup.");
    }
  };

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        setMessage(NOT_A_BACKUP);
        return;
      }
      const store = await storeP;
      // The legacy importer pulls in all drills content, so load it only when needed.
      const res = isLegacyDump(parsed)
        ? await (await import("@/lib/store/legacy")).importLegacy(store, parsed as Record<string, string>)
        : await importAll(store, parsed);
      setMessage(describe(res));
      onImported?.(res);
    } catch (err) {
      console.error(err);
      setMessage(IMPORT_FAILED);
    } finally {
      input.value = "";
    }
  };

  return (
    <section className={styles.storage} aria-labelledby="storage-heading">
      <Card>
        <h2 id="storage-heading" className={styles.subheading}>
          Storage
        </h2>
        <p className={styles.usage}>{`${mb(bytes)} MB of ${mb(VIDEO_CAP_BYTES)} MB used by videos`}</p>
        <div className={styles.row}>
          <Button variant="secondary" onClick={onExport}>
            Export backup
          </Button>
        </div>
        <div className={styles.field}>
          <label htmlFor="import-backup">Import backup</label>
          <input id="import-backup" type="file" accept="application/json,.json" onChange={onImport} />
        </div>
        <p role="status" className={styles.status}>
          {message}
        </p>
        <p className={styles.helper}>Videos aren&apos;t included in backups.</p>
      </Card>
    </section>
  );
}

export function StoragePanel({ storeP, onImported }: { storeP?: Promise<Store>; onImported?: OnImported }) {
  const { storeP: resolved, failed } = useStoreP(storeP);
  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (!resolved) return null;
  return <Panel storeP={resolved} onImported={onImported} />;
}
