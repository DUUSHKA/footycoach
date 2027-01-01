import type { ProfileInput } from "@/lib/store/store";
import type { Profile } from "@/lib/store/types";
import { cmToFtIn, ftInToCm, kgToLbs, lbsToKg } from "./units";

export type FormState = {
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

export const str = (n: number | undefined) => (n === undefined ? "" : String(n));
const num = (s: string) => {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) || n < 0 ? undefined : n;
};

export function toState(p: Profile | undefined): FormState {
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

export function heightCm(s: FormState): number | undefined {
  if (!s.heightEdited) return s.baseHeightCm;
  if (s.units === "metric") return num(s.height);
  const ft = num(s.feet);
  const inch = num(s.inches);
  if (ft === undefined && inch === undefined) return undefined;
  return ftInToCm(ft ?? 0, inch ?? 0);
}

export function weightKg(s: FormState): number | undefined {
  if (!s.weightEdited) return s.baseWeightKg;
  const w = num(s.weight);
  if (w === undefined) return undefined;
  return s.units === "imperial" ? lbsToKg(w) : w;
}

export function toInput(s: FormState): ProfileInput {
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
