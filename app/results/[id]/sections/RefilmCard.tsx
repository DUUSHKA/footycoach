import { Button, Card } from "@/components/ui";
import styles from "./sections.module.css";

type Props = {
  techniqueId: string;
  /** Set for a consistency, sequence or shot record so "Film again" opens the analyse screen in that mode. */
  mode?: "consistency" | "sequence" | "shot";
  refilm: { reason: string; filmingTips: string[] };
  onShowAnyway?: () => void;
};

export function RefilmCard({ techniqueId, mode, refilm, onShowAnyway }: Props) {
  // Sequence and shot clips have no single technique to preselect.
  const href =
    mode === "sequence" || mode === "shot"
      ? `/analyze?mode=${mode}`
      : `/analyze?technique=${encodeURIComponent(techniqueId)}${mode ? `&mode=${mode}` : ""}`;
  return (
    <Card>
      <div className={styles.stack}>
        <h2 className={styles.title}>We couldn&apos;t see enough</h2>
        <p className={styles.text}>{refilm.reason}</p>
        {refilm.filmingTips.length > 0 ? (
          <ul className={styles.list}>
            {refilm.filmingTips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        ) : null}
        <div className={styles.actions}>
          <Button href={href}>Film again</Button>
          {onShowAnyway ? (
            <Button variant="secondary" onClick={onShowAnyway}>
              Show the analysis anyway
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
