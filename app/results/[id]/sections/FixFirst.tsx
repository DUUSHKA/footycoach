import { Button, Card } from "@/components/ui";
import type { Fix } from "@/lib/results/view";
import styles from "./sections.module.css";

type Props = { fix: Fix; seekSec: number | null; onShow: (sec: number) => void };

export function FixFirst({ fix, seekSec, onShow }: Props) {
  return (
    <Card>
      <div className={styles.stack}>
        <h2 className={styles.title}>Fix this first</h2>
        <p className={styles.muted}>{fix.phase}</p>
        <p className={styles.text}>{fix.issue}</p>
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
