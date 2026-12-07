import { useEffect, useState } from 'react';

import { Panel } from '@/components/Panel';
import { StatTile } from '@/components/StatTile';
import { AnalysePanel } from '@/features/clips/AnalysePanel';
import { ClipTable } from '@/features/clips/ClipTable';
import { VideoReportView } from '@/features/clips/VideoReportView';
import { useTauriEvent } from '@/hooks/useTauriEvent';
import { ANALYSIS_PROGRESS } from '@/lib/api';
import { pct, thousands } from '@/lib/format';
import type { AnalysisProgress, ClipSummary } from '@/lib/types';
import { useClips } from '@/stores/useClips';

export function ClipsPage() {
  const { clips, totals, progress, running, message, load, analyse, importExisting, importVideos, onProgress } = useClips();
  const [open, setOpen] = useState<ClipSummary | null>(null);
  useEffect(() => {
    load();
  }, [load]);
  useTauriEvent<AnalysisProgress>(ANALYSIS_PROGRESS, onProgress);

  if (open) return <VideoReportView clip={open} onBack={() => setOpen(null)} />;

  const list = clips ?? [];
  const t = totals ?? { clips: 0, kills: 0, headshots: 0, deaths: 0, shots: 0 };
  const hsRate = t.kills ? t.headshots / t.kills : null;
  return (
    <>
      <h2 className="text-[clamp(26px,3.4vw,38px)]">Your clips</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Clips analysed" value={thousands(t.clips)} />
        <StatTile label="Kills" value={thousands(t.kills)} />
        <StatTile label="Headshot kills" value={hsRate === null ? '–' : pct(hsRate)} note={`${t.headshots} of ${t.kills}`} />
        <StatTile label="Deaths" value={thousands(t.deaths)} />
        <StatTile label="Shots fired" value={thousands(t.shots)} />
      </div>
      <Panel className="mt-5">
        <AnalysePanel running={running} progress={progress} message={message} empty={totals !== null && t.clips === 0}
          onAnalyse={analyse} onImport={importExisting} onImportVideos={importVideos} />
      </Panel>
      <Panel className="mt-5">
        <ClipTable clips={list} total={t.clips} onOpen={setOpen} />
      </Panel>
    </>
  );
}
