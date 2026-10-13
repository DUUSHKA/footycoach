import "server-only";
import { levelConfig } from "@/lib/engine/config/levels";
import type { Profile } from "@/lib/store/types";
import type { PromptCtx } from "../types";

const LEVEL_LABELS: Record<string, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  semi_pro: "Semi-Pro",
  professional: "Professional",
  elite: "Elite",
};

export function levelLabel(level: string): string {
  return Object.hasOwn(LEVEL_LABELS, level) ? LEVEL_LABELS[level] : LEVEL_LABELS.intermediate;
}

function heightText(p: Profile): string | null {
  if (p.heightCm === undefined) return null;
  if (p.units === "imperial") {
    const totalIn = Math.round(p.heightCm / 2.54);
    return `${Math.floor(totalIn / 12)}'${totalIn % 12}"`;
  }
  return `${Math.round(p.heightCm)} cm`;
}

function weightText(p: Profile): string | null {
  if (p.weightKg === undefined) return null;
  return p.units === "imperial"
    ? `${Math.round(p.weightKg * 2.20462)} lbs`
    : `${Math.round(p.weightKg)} kg`;
}

function profileSummary(p: Profile): string {
  const height = heightText(p);
  const weight = weightText(p);
  const parts = [
    `Name: ${p.name || "Player"}`,
    p.age !== undefined ? `Age: ${p.age}` : null,
    height ? `Height: ${height}` : null,
    weight ? `Weight: ${weight}` : null,
    `Dominant foot: ${p.foot}`,
    `Level: ${levelLabel(p.level)}`,
    p.position ? `Position: ${p.position}` : null,
  ];
  return parts.filter((x): x is string => x !== null).join(", ");
}

function measurementsBlock(ctx: PromptCtx): string | null {
  const m = ctx.measurements;
  if (!m) return null;
  const lines: (string | null)[] = [
    `- Peak-action moment: ~${m.actionTimeSec}s into the clip`,
    m.torsoLeanSetup !== null && m.torsoLeanAction !== null && m.torsoLeanFollow !== null
      ? `- Torso lean from vertical: setup ${m.torsoLeanSetup}° → action ${m.torsoLeanAction}° → follow-through ${m.torsoLeanFollow}°`
      : null,
    m.leftKneeAction !== null
      ? `- Left knee flexion at action (180° = straight leg): ${m.leftKneeAction}°`
      : null,
    m.rightKneeAction !== null
      ? `- Right knee flexion at action (180° = straight leg): ${m.rightKneeAction}°`
      : null,
    m.twistAction !== null
      ? `- Shoulder-hip separation (torso twist) at action: ${m.twistAction}°`
      : null,
    m.armSpreadAction !== null
      ? `- Arm spread at action: ${m.armSpreadAction}x shoulder width (>1.2x = arms extended for balance)`
      : null,
    m.headTiltAction !== null ? `- Head tilt forward at action: ${m.headTiltAction}°` : null,
    `- Tracking quality: ${m.framesTracked}/${m.framesTotal} frames measured`,
  ];
  return `Measured body mechanics (computer-vision pose tracking of THIS video — these are measurements, not estimates; trust them over visual impressions and reference the actual numbers in your bodyMechanics feedback):
${lines.filter((l): l is string => l !== null).join("\n")}
Camera-angle caveat: side-on filming makes these most accurate; if the video is face-on, weight the lean/twist numbers less.`;
}

/** The slow-motion note (leading newline), or "" when the clip is not slow motion. */
export const slowMoNote = (ctx: PromptCtx): string => {
  const f = ctx.slowMoFactor;
  return f !== null && f > 1
    ? `
SLOW MOTION DETECTED: Video is approximately ${f}x slow motion. Multiply any visual speed estimates by ${f}x for real-world speed. Technique mechanics are easier to observe in slow-mo — score based on what you see, not the apparent speed.`
    : "";
};

/** Item 1: role and task, slow-motion note, then the measured mechanics block when present. */
export const roleSection = (ctx: PromptCtx): string => {
  const head = `You are an elite soccer biomechanics coach. Watch this complete video of a player performing: ${ctx.technique.name}.${slowMoNote(ctx)}`;
  const block = measurementsBlock(ctx);
  return block ? `${head}

${block}` : head;
};

export const profileSection = (ctx: PromptCtx): string | null => {
  const p = ctx.profile;
  if (!p) return null;
  const mirror = p.foot === "left" ? "\nPlayer is left-footed — mirror all cues accordingly." : "";
  return `PLAYER PROFILE: ${profileSummary(p)}.${mirror}`;
};

export const previousSection = (ctx: PromptCtx): string | null => {
  const prev = ctx.previous;
  if (!prev) return null;
  const next = prev.nextStep ? `"${prev.nextStep}"` : "N/A";
  return `PREVIOUS SESSION CONTEXT: Last score was ${prev.score}/100 on ${prev.createdAt}. Coach recommended: ${next}. Total sessions on this technique: ${prev.count}.`;
};

export const proSection = (ctx: PromptCtx): string | null => {
  const pro = ctx.pro;
  if (!pro) return null;
  const name = ctx.proPlayer?.name ?? "the reference pro";
  return `PRO REFERENCE: ${name} — ${pro.style}
Pro cues: ${pro.cues.join("; ")}
Pro mechanics: ${JSON.stringify(pro.mechanics)}`;
};

export const levelSection = (ctx: PromptCtx): string => {
  const cfg = levelConfig(ctx.level);
  return `PLAYER LEVEL: ${levelLabel(ctx.level)}
LEVEL EXPECTATION: ${cfg.expectation}`;
};
