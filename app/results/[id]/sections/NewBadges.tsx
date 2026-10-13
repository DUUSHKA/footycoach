import { BADGES } from "@/lib/progress/badges";
import styles from "./sections.module.css";

/** Quiet line under the score; ids come from the URL, so unknown ones are dropped. */
export function NewBadges({ ids }: { ids?: string }) {
  const names = (ids ?? "")
    .split(",")
    .flatMap((id) => BADGES.find((b) => b.id === id)?.name ?? []);
  if (names.length === 0) return null;
  return <p className={styles.muted}>{`New badge: ${names.join(", ")}`}</p>;
}
