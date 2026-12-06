// The recorder's state: off, waiting for Valorant, recording, or analysing; plus its last error.
import { ErrorNote } from '@/components/ErrorNote';
import { Button } from '@/components/ui/button';
import { clipTime } from '@/lib/clips';
import { recorderLine } from '@/lib/matches';
import { cn } from '@/lib/utils';
import type { RecorderStatus } from '@/lib/types';

export function RecorderCard({ status, onSettings }: { status: RecorderStatus; onSettings: () => void }) {
  const live = status.recording !== null;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden className={cn('size-3 rounded-full', live ? 'animate-pulse bg-red' : status.source === 'recorder' ? 'bg-teal' : 'bg-muted-foreground')} />
        <p className="font-semibold">{recorderLine(status)}</p>
        {live && status.recording && <span className="text-sm text-muted-foreground">since {clipTime(status.recording[1])}</span>}
        <Button className="ml-auto" variant="outline" size="sm" onClick={onSettings}>Recorder settings</Button>
      </div>
      <ErrorNote message={status.error} />
      <p className="text-sm text-muted-foreground">
        Each recording covers one Valorant session, from launch to close. After analysis the numbers are kept and the video
        is deleted, unless you chose to keep videos.
      </p>
    </div>
  );
}
