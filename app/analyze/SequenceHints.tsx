"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { TechniqueOptions, techniqueName } from "./TechniqueOptions";
import styles from "./AnalyzeFlow.module.css";

export const MAX_HINTS = 8;

type Props = {
  hints: string[];
  onChange(hints: string[]): void;
  disabled?: boolean;
};

/** Optional ordered list of the techniques in a sequence clip; duplicates are allowed. */
export function SequenceHints({ hints, onChange, disabled }: Props) {
  const [choice, setChoice] = useState("");
  const full = hints.length >= MAX_HINTS;
  return (
    <fieldset className={styles.hintsBox} disabled={disabled}>
      <legend className={styles.legend}>Techniques you did (optional)</legend>
      {hints.length ? (
        <ol className={styles.hintList}>
          {hints.map((id, i) => (
            // Rows hold no state and duplicates are allowed, so the position is the key.
            <li key={i} className={styles.hintRow}>
              <span className={styles.hintName}>{techniqueName(id)}</span>
              <Button variant="ghost" onClick={() => onChange(hints.filter((_, j) => j !== i))}>
                <span aria-hidden="true">Remove</span>
                <span className={styles.hidden}>{`Remove ${techniqueName(id)}`}</span>
              </Button>
            </li>
          ))}
        </ol>
      ) : null}
      <div className={styles.addRow}>
        <label htmlFor="an-hint" className={styles.hidden}>
          Technique to add
        </label>
        <select id="an-hint" className={styles.select} value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Choose a technique</option>
          <TechniqueOptions />
        </select>
        <Button variant="secondary" disabled={!choice || full} onClick={() => onChange([...hints, choice])}>
          Add
        </Button>
      </div>
    </fieldset>
  );
}
