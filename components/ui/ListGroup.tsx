import Link from "next/link";
import { Icon } from "./Icon";
import styles from "./ListGroup.module.css";

/** One surface holding related rows, split by dividers. Children are ListRow items. */
export function ListGroup({ children }: { children: React.ReactNode }) {
  return <ul className={styles.group}>{children}</ul>;
}

type ListRowProps = { href: string; title: string; detail?: string; value?: React.ReactNode };

export function ListRow({ href, title, detail, value }: ListRowProps) {
  return (
    <li className={styles.item}>
      <Link href={href} className={styles.row}>
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          {detail ? <span className={styles.detail}>{detail}</span> : null}
        </span>
        {value ? <span className={styles.value}>{value}</span> : null}
        <span className={styles.chevron}>
          <Icon name="chevron" />
        </span>
      </Link>
    </li>
  );
}
