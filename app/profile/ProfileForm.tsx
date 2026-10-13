"use client";

import { useState, type FormEvent } from "react";
import { Button, Card } from "@/components/ui";
import { useProfile } from "@/lib/store/hooks";
import type { ProfileInput, Store } from "@/lib/store/store";
import type { Profile } from "@/lib/store/types";
import { cmToFtIn, ftInToCm, kgToLbs, lbsToKg } from "./units";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import styles from "./profile.module.css";

const LEVELS = [
  ["beginner", "Beginner"],
  ["intermediate", "Intermediate"],
  ["advanced", "Advanced"],
  ["semi_pro", "Semi-pro"],
  ["professional", "Professional"],
  ["elite", "Elite"],
] as const;

// Values are the old app's strings (kept so legacy profiles still match); labels are sentence case.
const POSITIONS = [
  ["Goalkeeper", "Goalkeeper"],
  ["Center Back", "Center back"],
  ["Full Back", "Full back"],
  ["Defensive Mid", "Defensive mid"],
  ["Central Mid", "Central mid"],
  ["Attacking Mid", "Attacking mid"],
  ["Winger", "Winger"],
  ["Striker", "Striker"],
] as const;

type FormState = {
  name: string;
  age: string;
  height: string;
  feet: string;
  inches: string;
  weight: string;
  foot: Profile["foot"];
  level: Profile["level"];
  position: string;
  units: Profile["units"];
  proGender: Profile["proGender"];
  // Last exact metric values. Used while the matching field is unedited, so unit toggles never drift them.
  baseHeightCm: number | undefined;
  baseWeightKg: number | undefined;
  heightEdited: boolean;
  weightEdited: boolean;
};

const str = (n: number | undefined) => (n === undefined ? "" : String(n));
const num = (s: string) => {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) || n < 0 ? undefined : n;
};

function toState(p: Profile | undefined): FormState {
  const imperial = p?.units === "imperial";
  const ftIn = p?.heightCm !== undefined ? cmToFtIn(p.heightCm) : undefined;
  return {
    name: p?.name ?? "",
    age: str(p?.age),
    height: imperial ? "" : str(p?.heightCm),
    feet: imperial ? str(ftIn?.ft) : "",
    inches: imperial ? str(ftIn?.inch) : "",
    weight: p?.weightKg === undefined ? "" : String(imperial ? kgToLbs(p.weightKg) : p.weightKg),
    foot: p?.foot ?? "right",
    level: p?.level ?? "intermediate",
    position: p?.position ?? "",
    units: p?.units ?? "metric",
    proGender: p?.proGender ?? "all",
    baseHeightCm: p?.heightCm,
    baseWeightKg: p?.weightKg,
    heightEdited: false,
    weightEdited: false,
  };
}

function heightCm(s: FormState): number | undefined {
  if (!s.heightEdited) return s.baseHeightCm;
  if (s.units === "metric") return num(s.height);
  const ft = num(s.feet);
  const inch = num(s.inches);
  if (ft === undefined && inch === undefined) return undefined;
  return ftInToCm(ft ?? 0, inch ?? 0);
}

function weightKg(s: FormState): number | undefined {
  if (!s.weightEdited) return s.baseWeightKg;
  const w = num(s.weight);
  if (w === undefined) return undefined;
  return s.units === "imperial" ? lbsToKg(w) : w;
}

function toInput(s: FormState): ProfileInput {
  const h = heightCm(s);
  const w = weightKg(s);
  const age = num(s.age);
  return {
    name: s.name.trim(),
    ...(age !== undefined ? { age } : {}),
    ...(h !== undefined ? { heightCm: h } : {}),
    ...(w !== undefined ? { weightKg: w } : {}),
    foot: s.foot,
    level: s.level,
    ...(s.position ? { position: s.position } : {}),
    units: s.units,
    proGender: s.proGender,
  };
}

function Fields({ initial, save }: { initial: Profile | undefined; save: (p: ProfileInput) => Promise<void> }) {
  const [s, setS] = useState(() => toState(initial));
  const [status, setStatus] = useState("");
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setS((prev) => ({ ...prev, [key]: value }));
    setStatus("");
  };

  const setMany = (patch: Partial<FormState>) => {
    setS((prev) => ({ ...prev, ...patch }));
    setStatus("");
  };

  const changeUnits = (units: Profile["units"]) => {
    // Convert what is on screen so the person's values carry over.
    const h = heightCm(s);
    const w = weightKg(s);
    const ftIn = h !== undefined ? cmToFtIn(h) : undefined;
    setS({
      ...s,
      units,
      // What is on screen becomes the new exact baseline; unedited fields round-trip untouched.
      baseHeightCm: h,
      baseWeightKg: w,
      heightEdited: false,
      weightEdited: false,
      height: units === "metric" ? str(h) : "",
      feet: units === "imperial" ? str(ftIn?.ft) : "",
      inches: units === "imperial" ? str(ftIn?.inch) : "",
      weight: w === undefined ? "" : String(units === "imperial" ? kgToLbs(w) : w),
    });
    setStatus("");
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      // Fields the form doesn't edit (level history, dismissal) are carried over unchanged.
      await save({
        ...(initial?.levelHistory ? { levelHistory: initial.levelHistory } : {}),
        ...(initial?.levelRecDismissedAt ? { levelRecDismissedAt: initial.levelRecDismissedAt } : {}),
        ...toInput(s),
      });
      setStatus("Profile saved");
    } catch (err) {
      console.error(err);
      setStatus("Couldn't save your profile.");
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <Card>
        <div className={styles.fields}>
          <div className={styles.field}>
            <label htmlFor="pf-name">Name</label>
            <input id="pf-name" type="text" value={s.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor="pf-age">Age</label>
            <input id="pf-age" type="number" inputMode="numeric" min={0} value={s.age} onChange={(e) => set("age", e.target.value)} />
          </div>
          <div className={styles.field}>
            <label htmlFor="pf-units">Units</label>
            <select id="pf-units" value={s.units} onChange={(e) => changeUnits(e.target.value as Profile["units"])}>
              <option value="metric">Metric</option>
              <option value="imperial">Imperial</option>
            </select>
          </div>
          {s.units === "metric" ? (
            <div className={styles.field}>
              <label htmlFor="pf-height">Height</label>
              <input id="pf-height" type="number" inputMode="decimal" min={0} step="any" value={s.height} onChange={(e) => setMany({ height: e.target.value, heightEdited: true })} />
              <span className={styles.unit}>cm</span>
            </div>
          ) : (
            <div className={styles.pair}>
              <div className={styles.field}>
                <label htmlFor="pf-feet">Height (ft)</label>
                <input id="pf-feet" type="number" inputMode="numeric" min={0} value={s.feet} onChange={(e) => setMany({ feet: e.target.value, heightEdited: true })} />
              </div>
              <div className={styles.field}>
                <label htmlFor="pf-inches">Height (in)</label>
                <input id="pf-inches" type="number" inputMode="decimal" min={0} step="any" value={s.inches} onChange={(e) => setMany({ inches: e.target.value, heightEdited: true })} />
              </div>
            </div>
          )}
          <div className={styles.field}>
            <label htmlFor="pf-weight">{s.units === "metric" ? "Weight" : "Weight (lbs)"}</label>
            <input id="pf-weight" type="number" inputMode="decimal" min={0} step="any" value={s.weight} onChange={(e) => setMany({ weight: e.target.value, weightEdited: true })} />
            {s.units === "metric" ? <span className={styles.unit}>kg</span> : null}
          </div>
          <div className={styles.field}>
            <label htmlFor="pf-foot">Preferred foot</label>
            <select id="pf-foot" value={s.foot} onChange={(e) => set("foot", e.target.value as Profile["foot"])}>
              <option value="left">Left</option>
              <option value="right">Right</option>
              <option value="both">Both</option>
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="pf-level">Level</label>
            <select id="pf-level" value={s.level} onChange={(e) => set("level", e.target.value as Profile["level"])}>
              {LEVELS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="pf-position">Position</label>
            <select id="pf-position" value={s.position} onChange={(e) => set("position", e.target.value)}>
              <option value="">Not set</option>
              {POSITIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="pf-pros">Pro references</label>
            <select id="pf-pros" value={s.proGender} onChange={(e) => set("proGender", e.target.value as Profile["proGender"])}>
              <option value="all">All</option>
              <option value="male">Men</option>
              <option value="female">Women</option>
            </select>
          </div>
        </div>
      </Card>
      <div className={styles.actions}>
        <Button type="submit">Save</Button>
        <p role="status" className={styles.status}>
          {status}
        </p>
      </div>
    </form>
  );
}

export function ProfileForm({ storeP }: { storeP?: Promise<Store> }) {
  const { storeP: resolved, failed } = useStoreP(storeP);
  if (failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (!resolved) return null;
  return <Loaded storeP={resolved} />;
}

function Loaded({ storeP }: { storeP: Promise<Store> }) {
  const { profile, loading, save } = useProfile(storeP);
  if (loading) return null;
  return <Fields initial={profile} save={save} />;
}
