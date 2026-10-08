import "server-only";

const BASE = "https://generativelanguage.googleapis.com";
const POLL_TRIES = 45;
const POLL_MS = 2000;
const EXPIRY_FALLBACK_MS = 48 * 60 * 60 * 1000;

export type UploadResult =
  | { ok: true; fileUri: string; mimeType: string; expiresAt: string }
  | { ok: false; message: string };

const fail = (message: string): UploadResult => ({ ok: false, message });
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function uploadToGemini(
  body: ReadableStream<Uint8Array>,
  meta: { bytes: number; mimeType: string },
  fetchImpl: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = defaultSleep,
): Promise<UploadResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("Upload isn't set up on the server.");
  const generic = fail("The upload failed. Try again.");

  const start = await fetchImpl(`${BASE}/upload/v1beta/files`, {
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
  });
  const uploadUrl = start.headers.get("X-Goog-Upload-URL");
  if (!start.ok || !uploadUrl) return generic;

  const put = await fetchImpl(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Length": String(meta.bytes),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body,
    duplex: "half",
  } as RequestInit & { duplex: "half" });
  if (!put.ok) return generic;
  const file = ((await put.json()) as { file?: { name?: string; uri?: string; mimeType?: string; expirationTime?: string } }).file;
  if (!file?.name || !file.uri) return generic;

  for (let i = 0; i < POLL_TRIES; i++) {
    const r = await fetchImpl(`${BASE}/v1beta/${file.name}`, { headers: { "x-goog-api-key": key } });
    if (r.ok) {
      const { state } = (await r.json()) as { state?: string };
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
  return fail("Processing took too long. Try again.");
}
