// Browser only. The package is imported dynamically inside the function so SSR,
// the build and tests never load it.
export type Landmarker = {
  detect: (image: HTMLCanvasElement) => { landmarks?: { x: number; y: number; visibility?: number }[][] };
};

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let cached: Promise<Landmarker> | null = null;

async function create(delegate: "GPU" | "CPU"): Promise<Landmarker> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  return (await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "IMAGE",
    numPoses: 1,
  })) as unknown as Landmarker;
}

export function loadLandmarker(): Promise<Landmarker> {
  if (cached) return cached;
  const p = create("GPU").catch(() => create("CPU"));
  cached = p;
  p.catch(() => {
    if (cached === p) cached = null;
  });
  return p;
}
