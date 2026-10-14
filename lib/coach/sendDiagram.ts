// Browser side of the technique comparison: posts a captured frame to /api/diagram.
export type DiagramCard = {
  title: string;
  checkpoints: { label: string; proTechnique: string; playerFocus: string; phase: string; score: number }[];
  keyDifference: string;
  visualCue: string;
};

export type DiagramRequest = {
  techniqueId: string;
  proId: string;
  phaseScores: Record<string, number>;
  image: { mediaType: "image/jpeg"; base64: string };
};

export type DiagramResult = { ok: true; diagram: DiagramCard } | { ok: false; message: string; status?: number };

const LOST = "Connection lost. Try again.";
const UNAVAILABLE = "The comparison isn't available right now. Try again later.";

export async function sendDiagram(req: DiagramRequest, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<DiagramResult> {
  let res: Response;
  try {
    res = await fetchImpl("/api/diagram", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    });
  } catch {
    return { ok: false, message: LOST };
  }
  let body: { diagram?: unknown; message?: unknown } = {};
  try {
    const parsed: unknown = await res.json();
    if (typeof parsed === "object" && parsed !== null) body = parsed;
  } catch {
    // Fall through to the generic message.
  }
  if (res.ok && typeof body.diagram === "object" && body.diagram !== null) return { ok: true, diagram: body.diagram as DiagramCard };
  const message = typeof body.message === "string" && body.message ? body.message : UNAVAILABLE;
  return { ok: false, message, status: res.status };
}
