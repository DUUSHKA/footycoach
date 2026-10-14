import { MAX_FRAME_BASE64 } from "@/lib/coach/limits";

export interface CapturedFrame {
  base64: string;
  dataUrl: string;
}

const PREFIX = "data:image/jpeg;base64,";

/** Draws the current video frame to a JPEG; null when the frame is blank, tainted or too large. */
export async function captureFrame(video: HTMLVideoElement, width = 640): Promise<CapturedFrame | null> {
  try {
    // readyState < HAVE_CURRENT_DATA: the frame would be blank.
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round((width * video.videoHeight) / video.videoWidth);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.6, 0.4]) {
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (!dataUrl.startsWith(PREFIX)) return null;
      const base64 = dataUrl.slice(PREFIX.length);
      if (base64.length > 0 && base64.length <= MAX_FRAME_BASE64) return { base64, dataUrl };
    }
    return null;
  } catch {
    return null;
  }
}
