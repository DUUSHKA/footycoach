import { Button, Card } from "@/components/ui";
import styles from "./sections.module.css";

type Props = {
  techniqueId: string;
  refilm: { reason: string; filmingTips: string[] };
  onShowAnyway?: () => void;
};

export function RefilmCard({ techniqueId, refilm, onShowAnyway }: Props) {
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
          <Button href={`/analyze?technique=${encodeURIComponent(techniqueId)}`}>Film again</Button>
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
