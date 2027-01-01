"use client";

import { useId, useState } from "react";
import { Icon } from "./Icon";
import styles from "./Section.module.css";

type SectionProps = {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
};

export function Section({ title, meta, defaultOpen = false, children }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const regionId = useId();
  return (
    <section className={styles.section}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={styles.title}>{title}</span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
        <span className={styles.chevron}>
          <Icon name="chevron" />
        </span>
      </button>
      <div id={regionId} role="region" aria-label={title} hidden={!open} className={styles.body}>
        {children}
      </div>
    </section>
  );
}
