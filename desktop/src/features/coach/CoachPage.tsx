import { useEffect } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { SampleNote } from '@/components/SampleNote';
import { CoachSession } from '@/features/coach/CoachSession';
import { MatchStatsForm } from '@/features/coach/MatchStatsForm';
import { RankCard } from '@/features/coach/RankCard';
import { useCoach } from '@/stores/useCoach';

export function CoachPage() {
  const { report, stats, error, load, saveStats } = useCoach();
  useEffect(() => {
    load();
  }, [load]);

  if (!report || !stats) return <ErrorNote message={error} />;
  return (
    <>
      <ErrorNote message={error} />
      {report.sample && <SampleNote />}
      <div className="grid items-start gap-5 min-[860px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <RankCard report={report} />
        <CoachSession report={report} usesMatchStats={Boolean(stats.hs)} />
      </div>
      <MatchStatsForm stats={stats} ranks={report.ranks} onChange={saveStats} />
    </>
  );
}
