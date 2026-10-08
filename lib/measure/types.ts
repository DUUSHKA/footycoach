// Shared with the browser: type only, no server-only import.
export type Measurements = {
  actionTimeSec: number;
  torsoLeanSetup: number | null;
  torsoLeanAction: number | null;
  torsoLeanFollow: number | null;
  leftKneeAction: number | null;
  rightKneeAction: number | null;
  twistAction: number | null;
  armSpreadAction: number | null;
  headTiltAction: number | null;
  framesTracked: number;
  framesTotal: number;
};
