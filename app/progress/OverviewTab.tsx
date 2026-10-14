import { techniqueIndex } from "@/content/client";
import { CategoryIdSchema } from "@/content/schema";
import { Radar } from "@/components/ui";
import { CATEGORY_LABELS } from "@/lib/progress/labels";
import { categoryScores, type TechniqueStats } from "@/lib/progress/stats";
import type { SequenceEntry } from "@/lib/progress/sequences";
import type { ShotEntry } from "@/lib/progress/shots";
import { SequencesBlock } from "./SequencesBlock";
import { ShotsBlock } from "./ShotsBlock";
import styles from "./progress.module.css";

export function OverviewTab({
  stats,
  sequences,
  shots,
}: {
  stats: Map<string, TechniqueStats>;
  sequences: SequenceEntry[];
  shots: ShotEntry[];
}) {
  const scores = categoryScores(stats, techniqueIndex);
  const cats = CategoryIdSchema.options;
  return (
    <div className={styles.stack}>
      <Radar title="Category averages" axes={cats.map((c) => ({
          label: CATEGORY_LABELS[c],
          value: scores[c].avg,
          ...(scores[c].trained ? {} : { note: "not trained" }),
        }))} />
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col">Trained</th>
            <th scope="col">Average best</th>
          </tr>
        </thead>
        <tbody>
          {cats.map((c) => (
            <tr key={c}>
              <th scope="row">{CATEGORY_LABELS[c]}</th>
              <td>{`${scores[c].trained}/${scores[c].total}`}</td>
              <td>{scores[c].trained ? scores[c].avg : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <SequencesBlock sequences={sequences} />
      <ShotsBlock shots={shots} />
    </div>
  );
}
