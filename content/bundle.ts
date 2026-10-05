import type { ContentBundle } from "./checks";
import { drills } from "./drills";
import { players } from "./players";
import { defendingPros } from "./pros/defending";
import { dribblingPros } from "./pros/dribbling";
import { firstTouchPros } from "./pros/first_touch";
import { freestylePros } from "./pros/freestyle";
import { passingPros } from "./pros/passing";
import { physicalPros } from "./pros/physical";
import { setPiecesPros } from "./pros/set_pieces";
import { shootingPros } from "./pros/shooting";
import { defendingTechniques } from "./techniques/defending";
import { dribblingTechniques } from "./techniques/dribbling";
import { firstTouchTechniques } from "./techniques/first_touch";
import { freestyleTechniques } from "./techniques/freestyle";
import { passingTechniques } from "./techniques/passing";
import { physicalTechniques } from "./techniques/physical";
import { setPiecesTechniques } from "./techniques/set_pieces";
import { shootingTechniques } from "./techniques/shooting";

export const contentBundle: ContentBundle = {
  players,
  drills,
  pros: [
    ...shootingPros,
    ...dribblingPros,
    ...passingPros,
    ...firstTouchPros,
    ...defendingPros,
    ...physicalPros,
    ...freestylePros,
    ...setPiecesPros,
  ],
  techniques: [
    ...shootingTechniques,
    ...dribblingTechniques,
    ...passingTechniques,
    ...firstTouchTechniques,
    ...defendingTechniques,
    ...physicalTechniques,
    ...freestyleTechniques,
    ...setPiecesTechniques,
  ],
};
