import "server-only";
import { z } from "zod";

const num = z.number().nullable();

/** Browser-side pose measurements as posted to the API routes. */
export const MeasurementsSchema = z.object({
  actionTimeSec: z.number(),
  torsoLeanSetup: num,
  torsoLeanAction: num,
  torsoLeanFollow: num,
  leftKneeAction: num,
  rightKneeAction: num,
  twistAction: num,
  armSpreadAction: num,
  headTiltAction: num,
  framesTracked: z.number(),
  framesTotal: z.number(),
});
