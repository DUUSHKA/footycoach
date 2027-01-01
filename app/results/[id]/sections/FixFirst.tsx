import { Button, Card } from "@/components/ui";
import type { Fix } from "@/lib/results/view";
import styles from "./sections.module.css";

type Props = { fix: Pick<Fix, "phase" | "issue" | "fix">; seekSec: number | null; onShow: (sec: number) => void };

export function FixFirst({ fix, seekSec, onShow }: Props) {
  return (
    <Card tone="emphasis">
      <div className={styles.fix}>
        <div className={styles.fixHead}>
          <h2 className={styles.fixLabel}>Fix this first</h2>
          {fix.phase ? <p className={styles.muted}>{fix.phase}</p> : null}
        </div>
        <p className={styles.fixIssue}>{fix.issue}</p>
        <p className={styles.text}>{fix.fix}</p>
        {seekSec !== null ? (
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => onShow(seekSec)}>
              Show me
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
