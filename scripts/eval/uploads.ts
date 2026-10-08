import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { uploadToGemini, type UploadResult } from "@/lib/engine/files";

export interface UploadEntry {
  fileUri: string;
  mimeType: string;
  uploadedAt: string;
  bytes: number;
}
export type UploadCache = Record<string, UploadEntry>;

export const CACHE_FILE = "eval/.cache/uploads.json";
const MAX_AGE_MS = 47 * 60 * 60 * 1000; // Gemini files expire after 48 h

/** Missing, or uploaded more than 47 h ago. */
export function needsUpload(entry: { uploadedAt: string } | undefined, now: Date): boolean {
  if (!entry) return true;
  const at = Date.parse(entry.uploadedAt);
  return Number.isNaN(at) || now.getTime() - at > MAX_AGE_MS;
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
  const r = await upload(body, { bytes, mimeType: "video/mp4" });
  if (!r.ok) return { error: r.message };
  cache[name] = { fileUri: r.fileUri, mimeType: r.mimeType, uploadedAt: now.toISOString(), bytes };
  writeCache(cache, opts.cacheFile);
  return { fileUri: r.fileUri, mimeType: r.mimeType };
}
