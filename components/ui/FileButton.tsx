import type { ChangeEvent, ReactNode } from "react";
import styles from "./FileButton.module.css";

type Props = {
  accept: string;
  capture?: "environment" | "user";
  disabled?: boolean;
  onFile: (file: File) => void;
  children: ReactNode;
};

/** A file input that looks like a secondary button. */
export function FileButton({ accept, capture, disabled, onFile, children }: Props) {
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Cleared so choosing the same file again still fires a change.
    e.target.value = "";
    if (file) onFile(file);
  };
  return (
    <label className={styles.button}>
      {children}
      <input className={styles.input} type="file" accept={accept} capture={capture} disabled={disabled} onChange={onChange} />
    </label>
  );
}
