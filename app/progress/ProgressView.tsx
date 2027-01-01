"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SampleData } from "@/app/_sample/SampleData";
import { Button, Card, Tabs } from "@/components/ui";
import { scored } from "@/lib/progress/score";
import { recentSequences } from "@/lib/progress/sequences";
import { recentShots } from "@/lib/progress/shots";
import { techniqueStats } from "@/lib/progress/stats";
import { trendSeries } from "@/lib/progress/trend";
import { useBadges, useHistory, useProfile } from "@/lib/store/hooks";
import type { Store } from "@/lib/store/store";
import { STORAGE_UNAVAILABLE } from "@/lib/store/useStoreP";
import { BadgesTab } from "./BadgesTab";
import { GapsTab } from "./GapsTab";
import { LevelTab } from "./LevelTab";
import { OverviewTab } from "./OverviewTab";
import { SequencesBlock } from "./SequencesBlock";
import { ShotsBlock } from "./ShotsBlock";
import { ScoresTab } from "./ScoresTab";
import styles from "./progress.module.css";

const TABS = [
  { id: "scores", label: "Scores" },
  { id: "overview", label: "Overview" },
  { id: "level", label: "Level" },
  { id: "badges", label: "Badges" },
  { id: "gaps", label: "Gaps" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

type Props = { storeP?: Promise<Store>; now?: Date };

/** Remounts after the sample data loads, so every hook reads the store again. */
export function ProgressView(props: Props) {
  const [version, setVersion] = useState(0);
  return <View key={version} {...props} onSampleLoaded={() => setVersion((v) => v + 1)} />;
}

function View({ storeP, now, onSampleLoaded }: Props & { onSampleLoaded: () => void }) {
  const history = useHistory(undefined, storeP);
  const { profile, loading: profileLoading } = useProfile(storeP);
  const { badges, loading: badgesLoading } = useBadges(storeP);
  const [tab, setTab] = useState<TabId>("scores");
  const records = history.items;
  const stats = useMemo(() => techniqueStats(records), [records]);
  const sessions = useMemo(() => scored(records).length, [records]);
  const trend = useMemo(() => trendSeries(records), [records]);
  const sequences = useMemo(() => recentSequences(records), [records]);
  const shots = useMemo(() => recentShots(records), [records]);
  const today = now ?? new Date();

  if (history.failed) return <p role="alert">{STORAGE_UNAVAILABLE}</p>;
  if (history.loading || profileLoading || badgesLoading) return null;
  if (sessions === 0) {
    return (
      <div className={styles.empty}>
        <Card>
          <div className={styles.emptyCard}>
            <p>No scored sessions yet. Analyse a clip to see your progress.</p>
            <Button href="/analyze" fullWidth>
              Analyse a clip
            </Button>
            {records.length === 0 ? <SampleData storeP={storeP} onLoaded={onSampleLoaded} /> : null}
          </div>
        </Card>
        <SequencesBlock sequences={sequences} />
        <ShotsBlock shots={shots} />
      </div>
    );
  }

  return (
    <div className={styles.view}>
      <div className={styles.headerRow}>
        <p className={styles.summary}>
          {`${plural(sessions, "scored session")} · ${plural(stats.size, "technique")} trained`}
        </p>
        <Link href="/compare" className={styles.link}>
          Compare two sessions
        </Link>
      </div>
      <Tabs label="Progress views" tabs={TABS} active={tab} onChange={setTab} variant="segmented">
        {tab === "scores" ? <ScoresTab stats={stats} trend={trend} /> : null}
        {tab === "overview" ? <OverviewTab stats={stats} sequences={sequences} shots={shots} /> : null}
        {tab === "level" ? <LevelTab records={records} stats={stats} profile={profile} now={today} /> : null}
        {tab === "badges" ? <BadgesTab badges={badges} stats={stats} now={today} /> : null}
        {tab === "gaps" ? <GapsTab records={records} stats={stats} /> : null}
      </Tabs>
    </div>
  );
}
