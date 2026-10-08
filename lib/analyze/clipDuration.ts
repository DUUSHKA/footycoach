// Browser only. Reads a clip's duration from a hidden <video>; null on error or after the timeout.
export function clipDuration(file: Blob, timeoutMs = 5000): Promise<number | null> {
  if (typeof URL.createObjectURL !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (value: number | null) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    video.preload = "metadata";
    video.muted = true;
    video.addEventListener("loadedmetadata", () => {
      const d = video.duration;
      finish(Number.isFinite(d) && d > 0 ? d : null);
    });
    video.addEventListener("error", () => finish(null));
    video.src = url;
  });
}
