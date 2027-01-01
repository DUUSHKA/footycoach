import Link from "next/link";
import styles from "./Button.module.css";

type ButtonProps = {
  variant?: "primary" | "secondary" | "ghost" | "quiet" | "danger";
  href?: string;
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  pressed?: boolean;
  fullWidth?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
  children: React.ReactNode;
};

export function Button({ variant = "primary", href, type, onClick, disabled, pressed, fullWidth, ref, children }: ButtonProps) {
  const className = `${styles.button} ${styles[variant]}${fullWidth ? ` ${styles.fullWidth}` : ""}`;
  if (href) {
    return (
      <Link href={href} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <button ref={ref} type={type ?? "button"} className={className} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      {children}
    </button>
  );
}
