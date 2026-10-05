import type { BaseRecord } from "./types";

export const base = (): Pick<BaseRecord, "userId" | "schemaVersion"> => ({ userId: "local", schemaVersion: 1 });

let lastMs = 0;
// Strictly increasing so records created in the same millisecond keep a stable order.
export const now = () => {
  lastMs = Math.max(Date.now(), lastMs + 1);
  return new Date(lastMs).toISOString();
};

export const newestFirst = <T>(items: T[], key: (t: T) => string) =>
  [...items].sort((a, b) => key(b).localeCompare(key(a)));
