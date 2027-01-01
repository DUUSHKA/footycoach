import { techniqueIndex } from "@/content/client";
import { ListGroup, ListRow } from "@/components/ui";
import { focusForDay } from "@/lib/drills/plan";
import type { AnalysisRecord, Profile } from "@/lib/store/types";
import { techniqueName } from "../progress/names";

type Props = { items: AnalysisRecord[]; profile: Profile | undefined; now: Date };

/** One row linking to the weekly plan. Uses the technique index only, so the drill library isn't loaded here. */
export function TodaysPlan({ items, profile, now }: Props) {
  const focus = focusForDay(items, techniqueIndex, now, profile);
  return (
    <ListGroup>
      <ListRow href="/drills" title={focus ? techniqueName(focus) : "Rest day"} detail="Today's plan" />
    </ListGroup>
  );
}
