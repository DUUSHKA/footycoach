"use client";

import { useState } from "react";
import type { ImportResult } from "@/lib/store/backup";
import type { Store } from "@/lib/store/store";
import { ProfileForm } from "./ProfileForm";
import { StoragePanel } from "./StoragePanel";

/** Remounts the profile form after an import adds a profile, so it shows the imported values. */
export function ProfileScreen({ storeP }: { storeP?: Promise<Store> }) {
  const [importVersion, setImportVersion] = useState(0);
  const onImported = (res: ImportResult) => {
    if (res.ok && res.added.profile) setImportVersion((v) => v + 1);
  };
  return (
    <>
      <ProfileForm key={importVersion} storeP={storeP} />
      <StoragePanel storeP={storeP} onImported={onImported} />
    </>
  );
}
