"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { useProfile } from "@/lib/store/hooks";
import type { ProfileInput, Store } from "@/lib/store/store";
import type { Profile } from "@/lib/store/types";
import { ProfileFields } from "./ProfileFields";
import { heightCm, str, toInput, toState, weightKg, type FormState } from "./profileState";
import { cmToFtIn, kgToLbs } from "./units";
import { STORAGE_UNAVAILABLE, useStoreP } from "@/lib/store/useStoreP";
import styles from "./profile.module.css";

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
      <ProfileFields s={s} set={set} setMany={setMany} changeUnits={changeUnits} />
      <div className={styles.actions}>
        <Button type="submit" fullWidth>Save</Button>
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
