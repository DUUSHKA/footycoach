"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import {
  runClientAnalysis,
  type AnalysisMode,
  type ClientAnalysisDeps,
  type Stage,
} from "@/lib/analyze/runClientAnalysis";
import { measureClip } from "@/lib/measure/measureClip";
import type { Store } from "@/lib/store/store";
import { SEQUENCE_ID } from "@/lib/sequence/ids";
import { SHOT_ID } from "@/lib/shot/ids";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import { SequenceHints } from "./SequenceHints";
import { INITIAL_SHOT, ShotOptions, shotRequest, type ShotChoice } from "./ShotOptions";
import { knownTechnique, TechniqueOptions } from "./TechniqueOptions";
import styles from "./AnalyzeFlow.module.css";

const STAGE_TEXT: Record<Stage, string> = {
  checking: "Checking the clip…",
  measuring: "Measuring your movement…",
  uploading: "Uploading the clip…",
  analysing: "Analysing…",
  saving: "Saving…",
};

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
  { id: "sequence", label: "Sequence" },
  { id: "shot", label: "Shot" },
];

const MODE_HINT: Partial<Record<AnalysisMode, string>> = {
  consistency: "Film 3–6 reps of the same technique in one clip.",
  sequence: "Do 2–6 different techniques back to back in one clip.",
};

export function AnalyzeFlow({ initialTechnique, initialMode, deps }: Props) {
  const { storeP, failed } = useStoreP(deps?.storeP);
  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (!storeP) return null;
  return <Form storeP={storeP} initialTechnique={initialTechnique} initialMode={initialMode} deps={deps} />;
}

function Form({ storeP, initialTechnique, initialMode, deps }: Props & { storeP: Promise<Store> }) {
  const router = useRouter();
  const [techniqueId, setTechniqueId] = useState(knownTechnique(initialTechnique) ? initialTechnique! : "");
  const [mode, setMode] = useState<AnalysisMode>(initialMode ?? "single");
  // Kept across mode switches; only sent in sequence mode.
  const [hints, setHints] = useState<string[]>([]);
  // Kept across mode switches; only sent in shot mode.
  const [shotChoice, setShotChoice] = useState<ShotChoice>(INITIAL_SHOT);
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

  const sequence = mode === "sequence";
  const shot = mode === "shot";
  // Null while "Other" holds an invalid distance; otherwise exactly what the shot options show.
  const shotReq = shotRequest(shotChoice);
  const ready = !!file && (sequence || (shot ? !!shotReq : !!techniqueId));

  const analyse = async () => {
    if (!file || !ready || busy) return;
    setBusy(true);
    setError("");
    setStage(null);
    let done = false;
    try {
      const store = await storeP;
      const run = deps?.run ?? runClientAnalysis;
      const r = await run(
        file,
        sequence ? SEQUENCE_ID : shot ? SHOT_ID : techniqueId,
        {
          store,
          measure: deps?.measure ?? measureClip,
          fetchImpl: deps?.fetchImpl,
          duration: deps?.duration,
          onStage: setStage,
        },
        mode,
        sequence ? hints : undefined,
        shot ? (shotReq ?? undefined) : undefined,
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
          {MODE_HINT[mode] ? <p className={styles.hint}>{MODE_HINT[mode]}</p> : null}
          {sequence ? (
            <SequenceHints hints={hints} onChange={setHints} disabled={busy} />
          ) : shot ? (
            <ShotOptions value={shotChoice} onChange={setShotChoice} disabled={busy} />
          ) : (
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
                <TechniqueOptions />
              </select>
            </div>
          )}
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
        <Button onClick={analyse} disabled={busy || !ready}>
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
