"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./BottomNav.module.css";

const ITEMS = [
  { href: "/", label: "Train", match: (p: string) => p === "/" || p.startsWith("/technique/") },
  { href: "/drills", label: "Drills", match: (p: string) => p === "/drills" },
  { href: "/progress", label: "Progress", match: (p: string) => p === "/progress" || p === "/compare" },
  { href: "/profile", label: "Profile", match: (p: string) => p === "/profile" },
];

export function BottomNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav aria-label="Main" className={styles.nav}>
      <ul className={styles.list}>
        {ITEMS.map((item) => {
          const current = item.match(pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={styles.link}
                aria-current={current ? "page" : undefined}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
