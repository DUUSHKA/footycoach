// Pure adapter from a stored shot record to what the shot results screen shows.
// Speed and keeper verdicts are always computed here from the record (never stored), with the
// player's corrections taking the place of the model's zone and times.
import type { Marker } from "@/components/ui/VideoPlayer";
import type { AnalysisOutcome } from "@/lib/engine/result";
import type { StoredShotResult } from "@/lib/engine/shot/result";
import { MISSES, SHOT_ID, SHOT_MODES, ZONES, type Zone } from "@/lib/shot/ids";
import { keeperOutcomes, type KeeperOutcome, type Verdict } from "@/lib/shot/keeper";
import { distanceLabel, SHOT_MODE_LABELS } from "@/lib/shot/labels";
import { shotSpeed } from "@/lib/shot/speed";
import type { AnalysisRecord } from "@/lib/store/types";
import { parseTimestamp } from "@/lib/time";

type Raw = StoredShotResult;
type Stored = Extract<AnalysisOutcome<Raw>, { status: "ok" | "refilm" }>;

export type ShotCorrection = NonNullable<Raw["corrections"]>;
type Row = { label: string; text: string };

export type KeeperView = KeeperOutcome & { verdictLabel: string };

export type ShotView = {
  status: "ok" | "refilm";
  techniqueId: string;
  modeLabel: string;
  distanceLabel: string;
  shotType: string;
  /** The zone and times in use: the player's corrections, else the model's. */
  zone: Zone;
  contactTime: string;
  arrivalTime: string;
  /** The model's own values, which "Reset to the analysis" restores. */
  original: { zone: Zone; contactTime: string; arrivalTime: string };
  corrected: boolean;
  zoneEvidence: string;
  speed: { text: string; source: "Measured" | "Estimated from power"; flag?: string; hint?: string };
  keepers: KeeperView[];
  quality: number;
  confidence: number;
  confidenceReason: string;
  summary: string;
  technique: Row[];
  flight: Row[];
  extras?: { title: "Penalty" | "Free kick"; rows: Row[]; note: string };
  tips: string[];
  toNextLevel: string;
  refilm?: { reason: string; filmingTips: string[] };
};

const VERDICT_LABELS: Record<Verdict, string> = {
  goal: "Goal",
  likely_goal: "Likely goal",
  close: "Close call",
  likely_save: "Likely save",
  save: "Saved",
  miss: "Missed",
};

const EVIDENCE_LABELS: Record<Raw["zoneEvidence"], string> = {
  net_movement: "Seen from the net moving",
  ball_in_net: "Seen in the net",
  flight_path: "Judged from the flight",
  missed: "Missed the goal",
};

const CAP_FLAG = "Check the contact and arrival times.";
const DISTANCE_HINT = "Add the distance for a measured speed";

const ALL_ZONES: readonly string[] = [...ZONES, ...MISSES];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export function asStored(r: AnalysisRecord): Stored | null {
  if (r.mode !== "shot" || r.legacy || !isObj(r.result)) return null;
  const o = r.result as { status?: unknown; result?: unknown };
  if (o.status !== "ok" && o.status !== "refilm") return null;
  const s = o.result;
  if (!isObj(s) || !ALL_ZONES.includes(s.zone as string) || !SHOT_MODES.includes(s.mode as never)) return null;
  if (typeof s.contactTime !== "string" || typeof s.arrivalTime !== "string") return null;
  if (typeof s.power !== "number" || typeof s.shotQuality !== "number" || !isObj(s.technique)) return null;
  return r.result as Stored;
}

/** "set_up" → "Set up". */
const humanise = (s: string) => {
  const t = s.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** The values in use: corrections over the model's. */
function effective(r: Raw) {
  const c = r.corrections ?? {};
  return {
    zone: c.zone ?? r.zone,
    contactTime: c.contactTime ?? r.contactTime,
    arrivalTime: c.arrivalTime ?? r.arrivalTime,
  };
}

function speedView(r: Raw, contactTime: string, arrivalTime: string) {
  // shotSpeed only measures a flight of 0.15–3 s, so a corrected arrival before the contact falls back
  // to the estimate and the speed is always positive (keeperOutcomes divides by it).
  const s = shotSpeed({ distanceM: r.distanceM, contactTime, arrivalTime, slowMoFactor: r.slowMoFactor, power: r.power });
  const view: ShotView["speed"] = {
    text: `${Math.round(s.mph)} mph · ${Math.round(s.kph)} km/h`,
    source: s.source === "measured" ? "Measured" : "Estimated from power",
    ...(s.capped ? { flag: CAP_FLAG } : {}),
    ...(s.source === "estimated" && r.distanceM === null ? { hint: DISTANCE_HINT } : {}),
  };
  return { mps: s.mps, mph: s.mph, view };
}

function extrasOf(r: Raw): ShotView["extras"] {
  if (r.penalty) {
    const p = r.penalty;
    return {
      title: "Penalty",
      rows: [
        { label: "Style", text: humanise(p.style) },
        { label: "Composure", text: String(p.composure) },
      ],
      note: p.note,
    };
  }
  if (r.freeKick) {
    const f = r.freeKick;
    return {
      title: "Free kick",
      rows: [
        { label: "Wall", text: humanise(f.wallClearance) },
        { label: "Dip", text: humanise(f.dip) },
      ],
      note: f.note,
    };
  }
  return undefined;
}

/** The few facts a Progress row shows, from the same corrected zone, speed and keeper maths as the results page. */
export function shotRowFacts(record: AnalysisRecord) {
  const stored = asStored(record);
  if (!stored) return null;
  const r = stored.result;
  const { zone, contactTime, arrivalTime } = effective(r);
  const speed = speedView(r, contactTime, arrivalTime);
  const semipro = keeperOutcomes({ zone, speedMps: speed.mps, distanceM: r.distanceM, mode: r.mode }).find(
    (k) => k.levelId === "semipro",
  );
  return {
    status: stored.status,
    mode: r.mode,
    zone,
    mph: Math.round(speed.mph),
    source: speed.view.source,
    goalChanceSemiPro: semipro?.goalChance ?? 0,
  };
}

export function toShotView(record: AnalysisRecord): ShotView | null {
  const stored = asStored(record);
  if (!stored) return null;
  const r = stored.result;
  const { zone, contactTime, arrivalTime } = effective(r);
  const speed = speedView(r, contactTime, arrivalTime);
  const keepers = keeperOutcomes({ zone, speedMps: speed.mps, distanceM: r.distanceM, mode: r.mode }).map((k) => ({
    ...k,
    verdictLabel: VERDICT_LABELS[k.verdict],
  }));
  const t = r.technique;
  const extras = extrasOf(r);
  return {
    status: stored.status,
    techniqueId: SHOT_ID,
    modeLabel: SHOT_MODE_LABELS[r.mode],
    distanceLabel: distanceLabel(r.distanceM),
    shotType: humanise(r.shotType),
    zone,
    contactTime,
    arrivalTime,
    original: { zone: r.zone, contactTime: r.contactTime, arrivalTime: r.arrivalTime },
    corrected: r.corrections !== undefined && Object.keys(r.corrections).length > 0,
    zoneEvidence: EVIDENCE_LABELS[r.zoneEvidence] ?? "",
    speed: speed.view,
    keepers,
    quality: r.shotQuality,
    confidence: r.confidenceScore,
    confidenceReason: r.confidenceReason,
    summary: r.summary,
    technique: [
      { label: "Approach", text: t.approach },
      { label: "Plant foot", text: t.plantFoot },
      { label: "Contact", text: t.contact },
      { label: "Follow-through", text: t.followThrough },
      { label: "Body shape", text: t.bodyShape },
    ],
    flight: [
      { label: "Trajectory", text: humanise(r.trajectory) },
      { label: "Curl", text: humanise(r.curl) },
      { label: "Power", text: `${r.power}/10` },
    ],
    ...(extras ? { extras } : {}),
    tips: r.tips ?? [],
    toNextLevel: r.toNextLevel,
    ...(stored.status === "refilm"
      ? { refilm: { reason: stored.reason, filmingTips: stored.filmingTips.slice(0, 4) } }
      : {}),
  };
}

/**
 * Applies a correction to a stored outcome, or clears them all with null. The model's values are never
 * touched; a correction equal to the model's value is dropped, and no corrections leaves no key.
 */
export function correct(outcome: AnalysisOutcome<Raw>, patch: ShotCorrection | null): AnalysisOutcome<Raw> {
  if (outcome.status !== "ok" && outcome.status !== "refilm") return outcome;
  const { corrections, ...model } = outcome.result;
  const merged: ShotCorrection = patch === null ? {} : { ...corrections, ...patch };
  const kept = Object.fromEntries(
    Object.entries(merged).filter(([k, v]) => v !== undefined && v !== model[k as keyof ShotCorrection]),
  ) as ShotCorrection;
  const result: Raw = Object.keys(kept).length > 0 ? { ...model, corrections: kept } : model;
  return { ...outcome, result };
}

/** Seconds as "m:ss.s", the format the model and parseTimestamp use. */
export function formatClock(sec: number): string {
  const tenths = Math.round(sec * 10);
  const m = Math.floor(tenths / 600);
  const s = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

/** Contact and arrival markers, each only when its time parses and fits the clip. */
export function buildShotMarkers(view: Pick<ShotView, "contactTime" | "arrivalTime">, durationSec: number): Marker[] {
  const points = [
    { id: "contact", label: "Contact", time: view.contactTime },
    { id: "arrival", label: "Arrival", time: view.arrivalTime },
  ];
  return points.flatMap((p) => {
    const sec = parseTimestamp(p.time);
    if (sec === null || sec > durationSec) return [];
    return [{ id: p.id, timeSec: sec, label: p.label, kind: "contact" as const }];
  });
}
