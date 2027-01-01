"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import styles from "./BottomNav.module.css";

const ITEMS = [
  { href: "/", icon: "train", label: "Train", match: (p: string) => p === "/" || p.startsWith("/technique/") },
  { href: "/drills", icon: "drills", label: "Drills", match: (p: string) => p === "/drills" },
  { href: "/progress", icon: "progress", label: "Progress", match: (p: string) => p === "/progress" || p === "/compare" },
  { href: "/profile", icon: "profile", label: "Profile", match: (p: string) => p === "/profile" },
] as const;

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
                <Icon name={item.icon} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
