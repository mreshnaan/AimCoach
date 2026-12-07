// Analysed clips, newest first. Click one for its report.
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { clipTime } from '@/lib/clips';
import { clock } from '@/lib/format';
import type { ClipSummary } from '@/lib/types';

const num = 'text-right tabular-nums';

export function ClipTable({ clips, total, onOpen }: { clips: ClipSummary[]; total: number; onOpen: (clip: ClipSummary) => void }) {
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Recorded</TableHead>
            <TableHead className={num}>Length</TableHead>
            <TableHead className={num}>Kills</TableHead>
            <TableHead className={num}>Headshots</TableHead>
            <TableHead className={num}>Deaths</TableHead>
            <TableHead className={num}>Shots</TableHead>
            <TableHead>Killed by</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {clips.length === 0 && (
            <TableRow><TableCell colSpan={8} className="text-muted-foreground">No analysed clips yet.</TableCell></TableRow>
          )}
          {clips.map((c) => (
            <TableRow key={c.key} className="cursor-pointer" onClick={() => onOpen(c)}>
              <TableCell>{clipTime(c.recordedAt)}</TableCell>
              <TableCell className={num}>{clock(c.duration)}</TableCell>
              <TableCell className={num}>{c.kills}</TableCell>
              <TableCell className={num}>{c.headshots}</TableCell>
              <TableCell className={num}>{c.deaths}</TableCell>
              <TableCell className={num}>{c.shots}</TableCell>
              <TableCell>{c.killerAgent ?? (c.deaths ? '–' : '')}</TableCell>
              <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => onOpen(c)}>Report</Button></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {total > clips.length && <p className="mt-2 text-sm text-muted-foreground">Showing the latest {clips.length} of {total} clips.</p>}
    </>
  );
}
