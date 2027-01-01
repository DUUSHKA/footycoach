import { ZONES, type Zone } from "@/lib/shot/ids";
import { ZONE_LABELS } from "@/lib/shot/labels";
import styles from "./shot.module.css";

// Misses read left to right under the goal.
const MISS_ROW: readonly Zone[] = ["miss_left", "miss_high", "miss_right"];

type Props = { zone: Zone; onPick: (zone: Zone) => void };

/** The goal seen from the shooter's side: nine zones, then a row of misses. Tapping one corrects the zone. */
export function GoalGrid({ zone, onPick }: Props) {
  const cell = (z: Zone) => (
    <button key={z} type="button" className={styles.zone} aria-pressed={z === zone} onClick={() => onPick(z)}>
      {ZONE_LABELS[z]}
    </button>
  );
  return (
    <div className={styles.goal} role="group" aria-label="Where the shot went">
      <div className={styles.frame}>{ZONES.map(cell)}</div>
      <div className={styles.misses}>{MISS_ROW.map(cell)}</div>
    </div>
  );
}
