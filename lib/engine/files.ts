import "server-only";

const BASE = "https://generativelanguage.googleapis.com";
const POLL_TRIES = 45;
const POLL_MS = 2000;
const EXPIRY_FALLBACK_MS = 48 * 60 * 60 * 1000;
const START_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 180_000;
const POLL_TIMEOUT_MS = 15_000;
const UPLOAD_FAILED = "The upload failed. Try again.";
const TOO_SLOW = "Processing took too long. Try again.";

export type UploadResult =
  | { ok: true; fileUri: string; mimeType: string; expiresAt: string }
  | { ok: false; message: string };

const fail = (message: string): UploadResult => ({ ok: false, message });
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** fetch that resolves to null instead of throwing (network error or timeout). */
async function attempt(fetchImpl: typeof fetch, url: string, init: RequestInit): Promise<Response | null> {
  try {
    return await fetchImpl(url, init);
  } catch (e) {
    console.error(`Gemini file request failed: ${e instanceof Error ? `${e.name} ${e.message}` : String(e)}`);
    return null;
  }
}

export async function uploadToGemini(
  body: ReadableStream<Uint8Array>,
  meta: { bytes: number; mimeType: string },
  fetchImpl: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = defaultSleep,
): Promise<UploadResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("Upload isn't set up on the server.");
  const generic = fail(UPLOAD_FAILED);

  const start = await attempt(fetchImpl, `${BASE}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(meta.bytes),
      "X-Goog-Upload-Header-Content-Type": meta.mimeType,
      "content-type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: `footycoach_${Date.now()}` } }),
    signal: AbortSignal.timeout(START_TIMEOUT_MS),
  });
  const uploadUrl = start?.headers.get("X-Goog-Upload-URL");
  if (!start?.ok || !uploadUrl) return generic;

  const put = await attempt(fetchImpl, uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Length": String(meta.bytes),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body,
    duplex: "half",
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  } as RequestInit & { duplex: "half" });
  if (!put?.ok) return generic;
  type FileInfo = { file?: { name?: string; uri?: string; mimeType?: string; expirationTime?: string } };
  const file = ((await put.json().catch(() => ({}))) as FileInfo).file;
  if (!file?.name || !file.uri) return generic;

  for (let i = 0; i < POLL_TRIES; i++) {
    const r = await attempt(fetchImpl, `${BASE}/v1beta/${file.name}`, {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(POLL_TIMEOUT_MS),
    });
    if (!r) return fail(TOO_SLOW);
    if (r.ok) {
      const { state } = (await r.json().catch(() => ({}))) as { state?: string };
      if (state === "ACTIVE") {
        return {
          ok: true,
          fileUri: file.uri,
          mimeType: file.mimeType ?? meta.mimeType,
          expiresAt: file.expirationTime ?? new Date(Date.now() + EXPIRY_FALLBACK_MS).toISOString(),
        };
      }
      if (state === "FAILED") return fail("Google couldn't process this clip. Try a shorter clip or a different format.");
    }
    await sleep(POLL_MS);
  }
  return fail(TOO_SLOW);
}
