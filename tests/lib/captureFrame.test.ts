import { afterEach, describe, expect, it, vi } from "vitest";
import { captureFrame } from "@/lib/video/captureFrame";

const video = (w: number, h: number) => ({ videoWidth: w, videoHeight: h, readyState: 4 }) as HTMLVideoElement;

function stubCanvas(toDataURL: (type: string, q: number) => string) {
  const drawImage = vi.fn();
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toDataURL: vi.fn(toDataURL) };
  vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLCanvasElement);
  return { canvas, drawImage };
}

afterEach(() => vi.restoreAllMocks());

describe("captureFrame", () => {
  it("draws at width 640 keeping aspect and returns base64 without the prefix", async () => {
    const { canvas, drawImage } = stubCanvas(() => "data:image/jpeg;base64,QUJD");
    const r = await captureFrame(video(1280, 720));
    expect(canvas.width).toBe(640);
    expect(canvas.height).toBe(360);
    expect(drawImage).toHaveBeenCalled();
    expect(canvas.toDataURL).toHaveBeenCalledWith("image/jpeg", 0.85);
    expect(r).toEqual({ base64: "QUJD", dataUrl: "data:image/jpeg;base64,QUJD" });
  });

  it("retries at lower quality when over 300 KB", async () => {
    const big = "A".repeat(300 * 1024 + 8);
    const { canvas } = stubCanvas((_t, q) => (q >= 0.85 ? `data:image/jpeg;base64,${big}` : "data:image/jpeg;base64,QUJD"));
    const r = await captureFrame(video(1280, 720));
    expect(r?.base64).toBe("QUJD");
    expect(canvas.toDataURL).toHaveBeenCalledTimes(2);
  });

  it("returns null for a blank video, a tainted canvas and a non-JPEG result", async () => {
    stubCanvas(() => "data:image/jpeg;base64,QUJD");
    expect(await captureFrame(video(0, 0))).toBeNull();
    vi.restoreAllMocks();
    stubCanvas(() => {
      throw new DOMException("tainted", "SecurityError");
    });
    expect(await captureFrame(video(640, 480))).toBeNull();
    vi.restoreAllMocks();
    stubCanvas(() => "data:,");
    expect(await captureFrame(video(640, 480))).toBeNull();
  });
});

describe("captureFrame readiness", () => {
  it("returns null while the video has no current frame data", async () => {
    stubCanvas(() => "data:image/jpeg;base64,QUJD");
    const v = { videoWidth: 1280, videoHeight: 720, readyState: 1 } as HTMLVideoElement;
    expect(await captureFrame(v)).toBeNull();
    expect(await captureFrame({ ...v, readyState: 2 } as HTMLVideoElement)).not.toBeNull();
  });
});
