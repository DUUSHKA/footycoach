import Link from "next/link";
import styles from "./Button.module.css";

type ButtonProps = {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  href?: string;
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
};

export function Button({ variant = "primary", href, type, onClick, disabled, children }: ButtonProps) {
  const className = `${styles.button} ${styles[variant]}`;
  if (href) {
    return (
      <Link href={href} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type ?? "button"} className={className} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
