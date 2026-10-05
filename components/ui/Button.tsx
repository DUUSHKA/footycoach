import Link from "next/link";
import styles from "./Button.module.css";

type ButtonProps = {
  variant?: "primary" | "secondary" | "ghost";
  href?: string;
  type?: "button" | "submit";
  onClick?: () => void;
  children: React.ReactNode;
};

export function Button({ variant = "primary", href, type, onClick, children }: ButtonProps) {
  const className = `${styles.button} ${styles[variant]}`;
  if (href) {
    return (
      <Link href={href} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type ?? "button"} className={className} onClick={onClick}>
      {children}
    </button>
  );
}
