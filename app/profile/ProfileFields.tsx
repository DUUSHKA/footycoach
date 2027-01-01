import { Card } from "@/components/ui";
import type { Profile } from "@/lib/store/types";
import type { FormState } from "./profileState";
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

type Props = {
  s: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  setMany: (patch: Partial<FormState>) => void;
  changeUnits: (units: Profile["units"]) => void;
};

function Group({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <Card>
        <h2 id={id} className={styles.subheading}>
          {title}
        </h2>
        <div className={styles.fields}>{children}</div>
      </Card>
    </section>
  );
}

export function ProfileFields({ s, set, setMany, changeUnits }: Props) {
  return (
    <>
      <Group id="pf-about" title="About you">
        <div className={`${styles.field} ${styles.wide}`}>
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
          <>
            <div className={styles.field}>
              <label htmlFor="pf-feet">Height (ft)</label>
              <input id="pf-feet" type="number" inputMode="numeric" min={0} value={s.feet} onChange={(e) => setMany({ feet: e.target.value, heightEdited: true })} />
            </div>
            <div className={styles.field}>
              <label htmlFor="pf-inches">Height (in)</label>
              <input id="pf-inches" type="number" inputMode="decimal" min={0} step="any" value={s.inches} onChange={(e) => setMany({ inches: e.target.value, heightEdited: true })} />
            </div>
          </>
        )}
        <div className={styles.field}>
          <label htmlFor="pf-weight">{s.units === "metric" ? "Weight" : "Weight (lbs)"}</label>
          <input id="pf-weight" type="number" inputMode="decimal" min={0} step="any" value={s.weight} onChange={(e) => setMany({ weight: e.target.value, weightEdited: true })} />
          {s.units === "metric" ? <span className={styles.unit}>kg</span> : null}
        </div>
      </Group>
      <Group id="pf-coaching" title="Coaching">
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
      </Group>
    </>
  );
}
