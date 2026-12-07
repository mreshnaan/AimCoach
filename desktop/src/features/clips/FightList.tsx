// Every fight in a video: when, how it went, and what stood out.
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { clock } from '@/lib/format';
import type { Fight, FightOutcome } from '@/lib/types';

const num = 'text-right tabular-nums';

const OUTCOME: Record<FightOutcome, { label: string; tone: string }> = {
  won: { label: 'Won', tone: 'bg-teal/15 text-teal' },
  traded: { label: 'Traded', tone: 'bg-muted text-foreground' },
  lost: { label: 'Lost', tone: 'bg-red/15 text-red' },
  open: { label: 'No result', tone: 'bg-muted text-muted-foreground' },
};

export function FightList({ fights }: { fights: Fight[] }) {
  if (fights.length === 0) return <p className="text-muted-foreground">No fights found in this video (no shots, kills or deaths read).</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>At</TableHead>
          <TableHead>Result</TableHead>
          <TableHead className={num}>Shots</TableHead>
          <TableHead className={num}>Kills</TableHead>
          <TableHead className={num}>Time to kill</TableHead>
          <TableHead>Notes</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {fights.map((f) => (
          <TableRow key={f.start}>
            <TableCell className="tabular-nums">{clock(f.start)}</TableCell>
            <TableCell><Badge className={OUTCOME[f.outcome].tone}>{OUTCOME[f.outcome].label}</Badge></TableCell>
            <TableCell className={num}>{f.shots}</TableCell>
            <TableCell className={num}>{f.kills}{f.headshots > 0 && <span className="text-muted-foreground"> ({f.headshots} HS)</span>}</TableCell>
            <TableCell className={num}>{f.timeToKill === null ? '–' : `${f.timeToKill.toFixed(1)} s`}</TableCell>
            <TableCell className="text-muted-foreground">{f.notes.join(' · ')}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
