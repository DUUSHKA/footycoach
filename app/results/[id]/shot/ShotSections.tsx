import { Card, Section } from "@/components/ui";
import type { ShotView } from "@/lib/results/shotView";
import shared from "../sections/sections.module.css";
import styles from "./shot.module.css";

type Row = { label: string; text: string };

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className={shared.rows}>
      {rows.map((r) => (
        <div key={r.label} className={shared.row}>
          <dt>{r.label}</dt>
          <dd>{r.text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SpeedCard({ speed }: { speed: ShotView["speed"] }) {
  return (
    <Card>
      <div className={shared.stack}>
        <h2 className={shared.title}>Speed</h2>
        <p className={styles.speed}>{speed.text}</p>
        <p className={shared.muted}>{speed.source}</p>
        {speed.flag ? <p className={styles.flag}>{speed.flag}</p> : null}
        {speed.hint ? <p className={shared.muted}>{speed.hint}</p> : null}
      </div>
    </Card>
  );
}

export function KeeperList({ keepers }: { keepers: ShotView["keepers"] }) {
  return (
    <Card>
      <div className={shared.stack}>
        <h2 className={shared.title}>Against a keeper</h2>
        <ol className={styles.keepers} aria-label="Keeper levels">
          {keepers.map((k) => (
            <li key={k.levelId} className={styles.keeper}>
              <span data-label="">{k.label}</span>
              <span data-chance="" className={styles.chance}>{`${k.goalChance}%`}</span>
              <span data-verdict="" className={styles.verdict}>{k.verdictLabel}</span>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

/** The collapsed detail sections: technique, flight, the mode's extras and tips. */
export function ShotDetails({ view }: { view: ShotView }) {
  return (
    <div>
      <Section title="Technique">
        <dl className={styles.technique}>
          {view.technique.map((r) => (
            <div key={r.label} className={shared.item}>
              <dt className={shared.muted}>{r.label}</dt>
              <dd className={styles.text}>{r.text}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Flight">
        <Rows rows={view.flight} />
      </Section>
      {view.extras ? (
        <Section title={view.extras.title}>
          <div className={shared.stack}>
            <Rows rows={view.extras.rows} />
            <p className={shared.text}>{view.extras.note}</p>
          </div>
        </Section>
      ) : null}
      <Section title="Tips">
        <div className={shared.stack}>
          {view.tips.length > 0 ? (
            <ul className={shared.list}>
              {view.tips.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          ) : null}
          <p className={shared.text}>{view.toNextLevel}</p>
        </div>
      </Section>
    </div>
  );
}
