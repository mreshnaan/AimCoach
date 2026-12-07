// One analysed video: totals, the biggest mistakes with drills, every fight, and a hand-off to the AI coach.
import { useEffect, useState } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { Panel } from '@/components/Panel';
import { StatTile } from '@/components/StatTile';
import { Button } from '@/components/ui/button';
import { askAbout } from '@/features/clips/askAbout';
import { FightList } from '@/features/clips/FightList';
import { MistakeCards } from '@/features/clips/MistakeCards';
import { api, errorText } from '@/lib/api';
import { clipTime } from '@/lib/clips';
import { clock, pct } from '@/lib/format';
import type { ClipSummary, VideoReport } from '@/lib/types';
import { useAsk } from '@/stores/useAsk';
import { useNav } from '@/stores/useNav';

export function VideoReportView({ clip, onBack }: { clip: ClipSummary; onBack: () => void }) {
  const [report, setReport] = useState<VideoReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { go, startDrill } = useNav();
  const ask = useAsk((s) => s.ask);

  useEffect(() => {
    let live = true;
    setReport(null);
    api.videoReport(clip.key).then((r) => live && setReport(r), (e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [clip.key]);

  const askCoach = () => {
    if (!report) return;
    go('ask');
    void ask(askAbout(report));
  };

  const h = report?.habits;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={onBack}>← All clips</Button>
        <h2 className="text-[clamp(24px,3vw,34px)]">Video from {clipTime(clip.recordedAt)}</h2>
        <span className="text-muted-foreground">{clock(clip.duration)}</span>
        {report && <Button className="ml-auto" onClick={askCoach}>Ask the AI coach about this video</Button>}
      </div>
      <div className="mt-4"><ErrorNote message={error} /></div>
      {!report && !error && <p className="mt-4 text-muted-foreground">Building the report…</p>}
      {report && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatTile label="Kills" value={String(report.kills)} note={`${report.headshots} headshots`} />
            <StatTile label="Deaths" value={String(report.deaths)} />
            <StatTile label="Fights" value={String(report.fights.length)} />
            <StatTile label="Shooting while moving" value={h?.moving == null ? '–' : pct(h.moving)} note="of bullets" />
            <StatTile label="Deep in a spray" value={h?.spraying == null ? '–' : pct(h.spraying)} note="of bullets" />
          </div>
          <Panel className="mt-5">
            <h3 className="mb-3 text-2xl">What to fix</h3>
            <MistakeCards mistakes={report.mistakes} onDrill={(task) => startDrill({ task })} />
          </Panel>
          <Panel className="mt-5">
            <h3 className="mb-3 text-2xl">Fights</h3>
            <FightList fights={report.fights} />
          </Panel>
        </>
      )}
    </>
  );
}
