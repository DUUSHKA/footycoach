import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { uploadToGemini, type UploadResult } from "@/lib/engine/files";

export interface UploadEntry {
  fileUri: string;
  mimeType: string;
  uploadedAt: string;
  /** From Google; needsUpload wants 2 h of headroom before it. */
  expiresAt?: string;
  bytes: number;
}
export type UploadCache = Record<string, UploadEntry>;

export const CACHE_FILE = "eval/.cache/uploads.json";
const MAX_AGE_MS = 47 * 60 * 60 * 1000; // Gemini files expire after 48 h

const MIN_HEADROOM_MS = 2 * 60 * 60 * 1000;

/** Missing, uploaded in the future or more than 47 h ago, or expiring within 2 h. */
export function needsUpload(entry: { uploadedAt: string; expiresAt?: string } | undefined, now: Date): boolean {
  if (!entry) return true;
  const at = Date.parse(entry.uploadedAt);
  if (Number.isNaN(at) || at > now.getTime() || now.getTime() - at > MAX_AGE_MS) return true;
  if (entry.expiresAt !== undefined) {
    const exp = Date.parse(entry.expiresAt);
    if (Number.isNaN(exp) || exp - now.getTime() < MIN_HEADROOM_MS) return true;
  }
  return false;
}

export function readCache(file = CACHE_FILE): UploadCache {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as UploadCache;
  } catch {
    return {};
  }
}

export function writeCache(cache: UploadCache, file = CACHE_FILE): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cache, null, 2));
}

export type Uploader = (
  body: ReadableStream<Uint8Array>,
  meta: { bytes: number; mimeType: string },
) => Promise<UploadResult>;

/** Cached upload for a clip; re-uploads when stale or when the file size changed. */
export async function ensureUpload(
  name: string,
  videoPath: string,
  cache: UploadCache,
  opts: { now?: Date; upload?: Uploader; cacheFile?: string } = {},
): Promise<{ fileUri: string; mimeType: string } | { error: string }> {
  const now = opts.now ?? new Date();
  const upload = opts.upload ?? uploadToGemini;
  const bytes = fs.statSync(videoPath).size;
  const entry = cache[name];
  if (entry && !needsUpload(entry, now) && entry.bytes === bytes) {
    return { fileUri: entry.fileUri, mimeType: entry.mimeType };
  }
  const body = Readable.toWeb(fs.createReadStream(videoPath)) as unknown as ReadableStream<Uint8Array>;
  const mimeType = videoPath.toLowerCase().endsWith(".mov") ? "video/quicktime" : "video/mp4";
  const r = await upload(body, { bytes, mimeType });
  if (!r.ok) return { error: r.message };
  cache[name] = { fileUri: r.fileUri, mimeType: r.mimeType, uploadedAt: now.toISOString(), expiresAt: r.expiresAt, bytes };
  writeCache(cache, opts.cacheFile);
  return { fileUri: r.fileUri, mimeType: r.mimeType };
}
