"use client";

import type { ShotRequest } from "@/lib/analyze/runClientAnalysis";
import { SHOT_MODES, type ShotMode } from "@/lib/shot/ids";
import { SHOT_MODE_LABELS, yardsLabel } from "@/lib/shot/labels";
import { shotFilmingTips } from "@/lib/shot/tips";
import styles from "./AnalyzeFlow.module.css";

const MODE_TEXT: Record<ShotMode, { label: string; hint: string }> = {
  openplay: { label: SHOT_MODE_LABELS.openplay, hint: "A shot from open play: first-time, volley, or after a dribble." },
  penalty: { label: SHOT_MODE_LABELS.penalty, hint: "From the spot, 12 yards." },
  freekick: { label: SHOT_MODE_LABELS.freekick, hint: "A dead-ball shot, with or without a wall." },
};

const CHIP_YARDS = [6, 12, 18, 25, 30];
const PENALTY_YARDS = 12;
const MIN_YARDS = 3;
const MAX_YARDS = 50;
const OTHER_ERROR = "Enter a distance from 3 to 50 yards.";

/**
 * The player's shot choices. `picked` is undefined until the player touches the distance; null means they
 * chose no distance. Only an untouched distance takes the penalty default.
 */
export type ShotChoice = { mode: ShotMode; picked: number | null | "other" | undefined; other: string };

export const INITIAL_SHOT: ShotChoice = { mode: "openplay", picked: undefined, other: "" };

export const yardsToMetres = (yd: number) => Math.round(yd * 0.9144 * 10) / 10;

/** The distance on screen: the player's pick, or 12 yd for an untouched penalty. */
function shown(c: ShotChoice): number | null | "other" {
  if (c.picked !== undefined) return c.picked;
  return c.mode === "penalty" ? PENALTY_YARDS : null;
}

function otherYards(text: string): number | null | "invalid" {
  if (text.trim() === "") return null;
  const yd = Number(text);
  return Number.isFinite(yd) && yd >= MIN_YARDS && yd <= MAX_YARDS ? yd : "invalid";
}

/** What the request sends for the choice on screen, or null while "Other" holds an invalid number. */
export function shotRequest(c: ShotChoice): ShotRequest | null {
  const s = shown(c);
  const yd = s === "other" ? otherYards(c.other) : s;
  if (yd === "invalid") return null;
  return { mode: c.mode, distanceM: yd === null ? null : yardsToMetres(yd) };
}

type Props = {
  value: ShotChoice;
  onChange(c: ShotChoice): void;
  disabled?: boolean;
};

export function ShotOptions({ value, onChange, disabled }: Props) {
  const current = shown(value);
  const invalid = current === "other" && otherYards(value.other) === "invalid";
  // Tapping the pressed chip clears it to "no distance", which also overrides the penalty default.
  const pick = (p: number | "other") => onChange({ ...value, picked: current === p ? null : p });
  return (
    <>
      <fieldset className={styles.modes} disabled={disabled}>
        <legend className={styles.hidden}>Shot type</legend>
        {SHOT_MODES.map((m) => (
          <label key={m} className={styles.mode}>
            <input
              className={styles.hidden}
              type="radio"
              name="an-shot-mode"
              value={m}
              checked={value.mode === m}
              onChange={() => onChange({ ...value, mode: m })}
            />
            <span>{MODE_TEXT[m].label}</span>
          </label>
        ))}
      </fieldset>
      <p className={styles.hint}>{MODE_TEXT[value.mode].hint}</p>
      <fieldset className={styles.hintsBox} disabled={disabled}>
        <legend className={styles.legend}>Distance (optional)</legend>
        <div className={styles.chips}>
          {CHIP_YARDS.map((yd) => (
            <button
              key={yd}
              type="button"
              className={styles.chip}
              aria-pressed={current === yd}
              onClick={() => pick(yd)}
            >
              {yardsLabel(yd)}
            </button>
          ))}
          <button type="button" className={styles.chip} aria-pressed={current === "other"} onClick={() => pick("other")}>
            Other
          </button>
        </div>
        {current === "other" ? (
          <div className={styles.field}>
            <label htmlFor="an-distance">Distance in yards</label>
            <input
              id="an-distance"
              className={styles.select}
              type="number"
              inputMode="decimal"
              min={MIN_YARDS}
              max={MAX_YARDS}
              step="any"
              value={value.other}
              aria-invalid={invalid}
              aria-describedby={invalid ? "an-distance-error" : undefined}
              onChange={(e) => onChange({ ...value, other: e.target.value })}
            />
            {invalid ? (
              <p id="an-distance-error" className={styles.fieldError}>
                {OTHER_ERROR}
              </p>
            ) : null}
          </div>
        ) : null}
      </fieldset>
      <div>
        <h2 className={styles.tipsHeading}>Filming tips</h2>
        <ul className={styles.tips}>
          {shotFilmingTips(value.mode).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
