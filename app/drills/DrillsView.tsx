"use client";

import { useState } from "react";
import { techniqueIndex } from "@/content/client";
import { Tabs } from "@/components/ui";
import type { Store } from "@/lib/store/store";
import { LibraryTab } from "./LibraryTab";
import styles from "./drills.module.css";

const MODES = [
  { id: "plan", label: "Plan" },
  { id: "library", label: "Library" },
] as const;
type Mode = (typeof MODES)[number]["id"];

export function DrillsView({
  storeP,
  now,
  technique,
}: {
  storeP?: Promise<Store>;
  now?: Date;
  technique?: string;
}) {
  const [mode, setMode] = useState<Mode>("library");
  const initialCategory = techniqueIndex.find((t) => t.id === technique)?.category;
  return (
    <Tabs label="Drills views" tabs={MODES} active={mode} onChange={setMode}>
      {mode === "plan" ? (
        <p className={styles.muted}>Your weekly plan is coming soon.</p>
      ) : (
        <LibraryTab storeP={storeP} now={now} initialCategory={initialCategory} />
      )}
    </Tabs>
  );
}
