"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import { techniqueIndex } from "@/content/client";
import type { CategoryId } from "@/content/schema";
import {
  runClientAnalysis,
  type AnalysisMode,
  type ClientAnalysisDeps,
  type Stage,
} from "@/lib/analyze/runClientAnalysis";
import { measureClip } from "@/lib/measure/measureClip";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import styles from "./AnalyzeFlow.module.css";

const CATEGORY_LABELS: Record<CategoryId, string> = {
  shooting: "Shooting",
  dribbling: "Dribbling",
  passing: "Passing",
  first_touch: "First touch",
  defending: "Defending",
  physical: "Physical",
  freestyle: "Freestyle",
  set_pieces: "Set pieces",
};

const STAGE_TEXT: Record<Stage, string> = {
  checking: "Checking the clip…",
  measuring: "Measuring your movement…",
  uploading: "Uploading the clip…",
  analysing: "Analysing…",
  saving: "Saving…",
};

const groups = (Object.keys(CATEGORY_LABELS) as CategoryId[])
  .map((c) => ({
    id: c,
    label: CATEGORY_LABELS[c],
    items: techniqueIndex.filter((t) => t.category === c),
  }))
  .filter((g) => g.items.length > 0);

export type AnalyzeDeps = {
  storeP?: Promise<Store>;
  run?: typeof runClientAnalysis;
  measure?: ClientAnalysisDeps["measure"];
  fetchImpl?: typeof fetch;
  duration?: ClientAnalysisDeps["duration"];
};

type Props = {
  initialTechnique?: string;
  initialMode?: AnalysisMode;
  deps?: AnalyzeDeps;
};

const MODES: { id: AnalysisMode; label: string }[] = [
  { id: "single", label: "One rep" },
  { id: "consistency", label: "Several reps" },
];

export function AnalyzeFlow({ initialTechnique, initialMode, deps }: Props) {
  const { storeP, failed } = useStoreP(deps?.storeP);
  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (!storeP) return null;
  return <Form storeP={storeP} initialTechnique={initialTechnique} initialMode={initialMode} deps={deps} />;
}

const known = (id: string | undefined) => techniqueIndex.some((t) => t.id === id);

function Form({ storeP, initialTechnique, initialMode, deps }: Props & { storeP: Promise<Store> }) {
  const router = useRouter();
  const [techniqueId, setTechniqueId] = useState(known(initialTechnique) ? initialTechnique! : "");
  const [mode, setMode] = useState<AnalysisMode>(initialMode ?? "single");
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const pick = (files: FileList | null) => {
    setFile(files?.[0] ?? null);
    setError("");
  };

  const analyse = async () => {
    if (!file || !techniqueId || busy) return;
    setBusy(true);
    setError("");
    setStage(null);
    let done = false;
    try {
      const store = await storeP;
      const run = deps?.run ?? runClientAnalysis;
      const r = await run(
        file,
        techniqueId,
        {
          store,
          measure: deps?.measure ?? measureClip,
          fetchImpl: deps?.fetchImpl,
          duration: deps?.duration,
          onStage: setStage,
        },
        mode,
      );
      if (r.ok) {
        done = true;
        router.push(`/results/${r.analysisId}${r.newBadges.length ? `?badges=${r.newBadges.join(",")}` : ""}`);
      } else {
        setError(r.message);
      }
    } catch (err) {
      console.error(err);
      setError("Something went wrong. Try again.");
    } finally {
      if (!done) {
        setBusy(false);
        setStage(null);
      }
    }
  };

  return (
    <div className={styles.flow}>
      <Card>
        <div className={styles.fields}>
          <fieldset className={styles.modes} disabled={busy}>
            <legend className={styles.hidden}>Analysis type</legend>
            {MODES.map((m) => (
              <label key={m.id} className={styles.mode}>
                <input
                  className={styles.hidden}
                  type="radio"
                  name="an-mode"
                  value={m.id}
                  checked={mode === m.id}
                  onChange={() => setMode(m.id)}
                />
                <span>{m.label}</span>
              </label>
            ))}
          </fieldset>
          {mode === "consistency" ? (
            <p className={styles.hint}>Film 3–6 reps of the same technique in one clip.</p>
          ) : null}
          <div className={styles.field}>
            <label htmlFor="an-technique">Technique</label>
            <select
              id="an-technique"
              value={techniqueId}
              disabled={busy}
              onChange={(e) => {
                setTechniqueId(e.target.value);
                setError("");
              }}
            >
              <option value="">Choose a technique</option>
              {groups.map((g) => (
                <optgroup key={g.id} label={g.label}>
                  {g.items.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className={styles.pickers}>
            <label className={styles.picker}>
              Film a clip
              <input
                className={styles.hidden}
                type="file"
                accept="video/*"
                capture="environment"
                disabled={busy}
                onChange={(e) => pick(e.target.files)}
              />
            </label>
            <label className={styles.picker}>
              Choose from library
              <input
                className={styles.hidden}
                type="file"
                accept="video/*"
                disabled={busy}
                onChange={(e) => pick(e.target.files)}
              />
            </label>
          </div>
          <p className={styles.file}>{file ? file.name : "No clip chosen"}</p>
        </div>
      </Card>
      <div className={styles.actions}>
        <Button onClick={analyse} disabled={busy || !file || !techniqueId}>
          Analyse
        </Button>
        <p role="status" className={styles.status}>
          {stage ? STAGE_TEXT[stage] : ""}
        </p>
      </div>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
