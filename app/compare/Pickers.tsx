import { techniqueIndex } from "@/content/client";
import type { CompareMode, Selection } from "@/lib/progress/compare";
import { dayLabel } from "@/lib/progress/dates";
import styles from "./compare.module.css";

const MODE_LABELS: Record<CompareMode, string> = { single: "One rep", consistency: "Several reps" };

/** "Today · 72"; when two sessions would read the same, the local time is added. */
function sessionLabels(sessions: Selection["sessions"], now: Date): [string, string][] {
  const base = sessions.map((s) => `${dayLabel(s.record.createdAt, now)} · ${s.score}`);
  return sessions.map((s, i) => {
    if (base.filter((b) => b === base[i]).length < 2) return [s.record.id, base[i]];
    const d = new Date(s.record.createdAt);
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return [s.record.id, `${base[i]} · ${time}`];
  });
}

export type Pick = { technique?: string; mode?: string; a?: string; b?: string };

type FieldProps = { label: string; wide?: boolean; value: string; onChange: (v: string) => void; children: React.ReactNode };

function Field({ label, wide, value, onChange, children }: FieldProps) {
  return (
    <label className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <select className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export function Pickers({ sel, now, onPick }: { sel: Selection; now: Date; onPick: (p: Pick) => void }) {
  const keep = { technique: sel.technique, mode: sel.mode, a: sel.a.record.id, b: sel.b.record.id };
  const sessionOptions = sessionLabels(sel.sessions, now).map(([id, label]) => (
    <option key={id} value={id}>
      {label}
    </option>
  ));
  return (
    <div className={styles.pickers}>
      <Field label="Technique" wide value={sel.technique} onChange={(technique) => onPick({ technique })}>
        {sel.choices.map((c) => (
          <option key={c.techniqueId} value={c.techniqueId}>
            {techniqueIndex.find((t) => t.id === c.techniqueId)?.name ?? c.techniqueId}
          </option>
        ))}
      </Field>
      {sel.modes.length > 1 ? (
        <Field label="Mode" wide value={sel.mode} onChange={(mode) => onPick({ technique: sel.technique, mode })}>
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
