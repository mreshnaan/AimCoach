// Matches screen: every recorded match kept long-term, totals, and the recorder's state.
import { useEffect } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { Panel } from '@/components/Panel';
import { StatTile } from '@/components/StatTile';
import { MatchTable } from '@/features/matches/MatchTable';
import { RecorderCard } from '@/features/matches/RecorderCard';
import { RiotPanel } from '@/features/matches/RiotPanel';
import { useTauriEvent } from '@/hooks/useTauriEvent';
import { RECORDER_STATUS } from '@/lib/api';
import { pct, playTime, thousands } from '@/lib/format';
import { kd } from '@/lib/matches';
import type { RecorderStatus } from '@/lib/types';
import { useMatches } from '@/stores/useMatches';
import { useNav } from '@/stores/useNav';

export function MatchesPage() {
  const { matches, totals, status, message, load, onStatus, retry, remove } = useMatches();
  const go = useNav((s) => s.go);
  useEffect(() => {
    load();
  }, [load]);
  useTauriEvent<RecorderStatus>(RECORDER_STATUS, onStatus);

  const t = totals ?? { matches: 0, kills: 0, deaths: 0, headshots: 0, shots: 0, seconds: 0 };
  const ratio = kd(t.kills, t.deaths);
  return (
    <>
      <h2 className="text-[clamp(26px,3.4vw,38px)]">Your matches</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Matches analysed" value={thousands(t.matches)} />
        <StatTile label="Time played" value={t.seconds ? playTime(t.seconds) : '–'} />
        <StatTile label="K/D" value={ratio === null ? '–' : String(ratio)} note={`${t.kills} kills, ${t.deaths} deaths`} />
        <StatTile label="Headshot kills" value={t.kills ? pct(t.headshots / t.kills) : '–'} note={`${t.headshots} of ${t.kills}`} />
        <StatTile label="Shots fired" value={thousands(t.shots)} />
      </div>
      {status && (
        <Panel className="mt-5">
          <RecorderCard status={status} onSettings={() => go('settings')} />
        </Panel>
      )}
      <Panel className="mt-5">
        <ErrorNote message={message} />
        <MatchTable matches={matches ?? []} onRetry={retry} onDelete={remove} />
      </Panel>
      <Panel className="mt-5">
        <RiotPanel />
      </Panel>
    </>
  );
}
