import type { Store } from "./store";

/** Best-effort crash-log entry: waits for the store, never throws (the user already sees the error). */
export async function logCrash(storeP: Promise<Store> | undefined, context: string, err: unknown): Promise<void> {
  try {
    await (await storeP)?.crashLog.add(context, err instanceof Error ? err.message : String(err));
  } catch {
    // Logging must never make a failure worse.
  }
}
