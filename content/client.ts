import type { CategoryId, Player, Pro, Technique } from "./schema";
import { defendingTechniques } from "./techniques/defending";
import { dribblingTechniques } from "./techniques/dribbling";
import { firstTouchTechniques } from "./techniques/first_touch";
import { freestyleTechniques } from "./techniques/freestyle";
import { passingTechniques } from "./techniques/passing";
import { physicalTechniques } from "./techniques/physical";
import { setPiecesTechniques } from "./techniques/set_pieces";
import { shootingTechniques } from "./techniques/shooting";

export type TechniqueSummary = Pick<Technique, "id" | "name" | "emoji" | "category" | "difficulty">;

const allTechniques: readonly Technique[] = [
  ...shootingTechniques,
  ...dribblingTechniques,
  ...passingTechniques,
  ...firstTouchTechniques,
  ...defendingTechniques,
  ...physicalTechniques,
  ...freestyleTechniques,
  ...setPiecesTechniques,
];

export const techniqueIndex: TechniqueSummary[] = allTechniques.map(
  ({ id, name, emoji, category, difficulty }) => ({ id, name, emoji, category, difficulty }),
);

async function importPros(cat: CategoryId): Promise<readonly Pro[]> {
  switch (cat) {
    case "shooting":
      return (await import("./pros/shooting")).shootingPros;
    case "dribbling":
      return (await import("./pros/dribbling")).dribblingPros;
    case "passing":
      return (await import("./pros/passing")).passingPros;
    case "first_touch":
      return (await import("./pros/first_touch")).firstTouchPros;
    case "defending":
      return (await import("./pros/defending")).defendingPros;
    case "physical":
      return (await import("./pros/physical")).physicalPros;
    case "freestyle":
      return (await import("./pros/freestyle")).freestylePros;
    case "set_pieces":
      return (await import("./pros/set_pieces")).setPiecesPros;
  }
}

export async function loadProsForCategory(
  cat: CategoryId,
): Promise<{ pros: Pro[]; players: Player[] }> {
  const [pros, { players }] = await Promise.all([importPros(cat), import("./players")]);
  const wanted = new Set(pros.map((p) => p.playerId));
  return { pros: [...pros], players: players.filter((p) => wanted.has(p.id)) };
}
