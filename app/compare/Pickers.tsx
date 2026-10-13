import { techniqueIndex } from "@/content/client";
import type { CompareMode, Selection } from "@/lib/progress/compare";
import { dayLabel } from "@/lib/progress/dates";
import styles from "./compare.module.css";

const MODE_LABELS: Record<CompareMode, string> = { single: "One rep", consistency: "Several reps" };

export type Pick = { technique?: string; mode?: string; a?: string; b?: string };

type FieldProps = { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode };

function Field({ label, value, onChange, children }: FieldProps) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <select className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export function Pickers({ sel, now, onPick }: { sel: Selection; now: Date; onPick: (p: Pick) => void }) {
  const keep = { technique: sel.technique, mode: sel.mode, a: sel.a.record.id, b: sel.b.record.id };
  const sessionOptions = sel.sessions.map((s) => (
    <option key={s.record.id} value={s.record.id}>{`${dayLabel(s.record.createdAt, now)} · ${s.score}`}</option>
  ));
  return (
    <div className={styles.pickers}>
      <Field label="Technique" value={sel.technique} onChange={(technique) => onPick({ technique })}>
        {sel.choices.map((c) => (
          <option key={c.techniqueId} value={c.techniqueId}>
            {techniqueIndex.find((t) => t.id === c.techniqueId)?.name ?? c.techniqueId}
          </option>
        ))}
      </Field>
      {sel.modes.length > 1 ? (
        <Field label="Mode" value={sel.mode} onChange={(mode) => onPick({ technique: sel.technique, mode })}>
          {sel.modes.map((m) => (
            <option key={m} value={m}>
              {MODE_LABELS[m]}
            </option>
          ))}
        </Field>
      ) : null}
      <Field label="Session A" value={keep.a} onChange={(a) => onPick({ ...keep, a })}>
        {sessionOptions}
      </Field>
      <Field label="Session B" value={keep.b} onChange={(b) => onPick({ ...keep, b })}>
        {sessionOptions}
      </Field>
    </div>
  );
}
