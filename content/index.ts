import "server-only";
import { contentBundle } from "./bundle";
import type { Player, Pro, Technique } from "./schema";

export type GenderPref = "all" | "female" | "male";

const techniquesById = new Map<string, Technique>(contentBundle.techniques.map((t) => [t.id, t]));
const playersById = new Map<string, Player>(contentBundle.players.map((p) => [p.id, p]));
const prosByTechnique = new Map<string, Pro[]>();
for (const pro of contentBundle.pros) {
  const list = prosByTechnique.get(pro.techniqueId);
  if (list) list.push(pro);
  else prosByTechnique.set(pro.techniqueId, [pro]);
}

export function getTechnique(id: string): Technique | undefined {
  return techniquesById.get(id);
}

export function listTechniques(): Technique[] {
  return contentBundle.techniques;
}

export function getPlayer(id: string): Player | undefined {
  return playersById.get(id);
}

// Gender comes from the player record. If no pro matches the preference,
// return every pro and flag the fallback so the UI can say so.
export function getPros(techniqueId: string, pref: GenderPref): { pros: Pro[]; fallback: boolean } {
  const all = prosByTechnique.get(techniqueId) ?? [];
  if (pref === "all") return { pros: all, fallback: false };
  const want = pref === "female" ? "f" : "m";
  const matched = all.filter((p) => playersById.get(p.playerId)?.gender === want);
  if (matched.length > 0) return { pros: matched, fallback: false };
  return { pros: all, fallback: all.length > 0 };
}
