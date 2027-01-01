"use client";

import { useState } from "react";
import { techniqueIndex } from "@/content/client";
import { Tabs } from "@/components/ui";
import type { Store } from "@/lib/store/store";
import { LibraryTab } from "./LibraryTab";
import { PlanTab } from "./PlanTab";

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
  const [mode, setMode] = useState<Mode>(technique ? "library" : "plan");
  const initialCategory = techniqueIndex.find((t) => t.id === technique)?.category;
  return (
    <Tabs label="Drills views" tabs={MODES} active={mode} onChange={setMode} variant="segmented">
      {mode === "plan" ? (
        <PlanTab storeP={storeP} now={now} />
      ) : (
        <LibraryTab storeP={storeP} now={now} initialCategory={initialCategory} />
      )}
    </Tabs>
  );
}
