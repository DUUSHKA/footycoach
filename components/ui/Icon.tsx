import styles from "./Icon.module.css";

/** 24 x 24 stroke paths; colour comes from the surrounding text. */
const PATHS = {
  train: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5 3.8 2.8-1.4 4.4H9.6l-1.4-4.4L12 8Zm0-5v5m8.6 1.2-4.8 1.6m1.5 8.5-2.9-4.1m-7.7 4.1 2.9-4.1M3.4 9.2l4.8 1.6",
  drills: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  progress: "M4 4v16h16M8 15l4-4 3 2 5-6",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0",
  chevron: "m9 6 6 6-6 6",
} as const;

export type IconName = keyof typeof PATHS;

/** Decorative: always sits beside a text label, so it is hidden from screen readers. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
