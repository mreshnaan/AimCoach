import { useEffect } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { Panel } from '@/components/Panel';
import { AimlabLogForm } from '@/features/progress/AimlabLogForm';
import { BestsTable } from '@/features/progress/BestsTable';
import { HistoryTable } from '@/features/progress/HistoryTable';
import { RecentLogs } from '@/features/progress/RecentLogs';
import { ScoreChart } from '@/features/progress/ScoreChart';
import { bests, recentLogs, scoreHeadline } from '@/lib/progress';
import { useProgress } from '@/stores/useProgress';

const RECENT_LOGS = 10;

export function ProgressPage() {
  const { data, error, load, addLog, deleteLog } = useProgress();
  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <ErrorNote message={error} />;
  return (
    <>
      <ErrorNote message={error} />
      <Panel>
        <h2 className="text-[clamp(26px,3.4vw,38px)]">{scoreHeadline(data.tests)}</h2>
        <ScoreChart tests={data.tests} ranks={data.ranks} />
      </Panel>
      <div className="mt-5 grid items-start gap-5 min-[860px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Panel>
          <h3 className="text-xl">Log an Aim Lab run</h3>
          <AimlabLogForm tasks={data.tasks} onAdd={addLog} />
          <div className="mt-5"><BestsTable bests={bests(data.logs, data.tasks)} /></div>
        </Panel>
        <Panel>
          <h3 className="text-xl">Test history</h3>
          <HistoryTable tests={data.tests} ranks={data.ranks} />
          <h3 className="mt-5 text-xl">Recent Aim Lab runs</h3>
          <RecentLogs logs={recentLogs(data.logs, RECENT_LOGS)} onDelete={deleteLog} />
        </Panel>
      </div>
    </>
  );
}
