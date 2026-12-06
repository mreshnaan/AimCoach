// Recorded matches, newest first, with retry for failed ones and delete.
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { clipTime } from '@/lib/clips';
import { playTime } from '@/lib/format';
import { canRetry, kd, STATUS_LABEL } from '@/lib/matches';
import type { MatchRow } from '@/lib/types';

const num = 'text-right tabular-nums';

interface Props {
  matches: MatchRow[];
  onRetry: (id: number) => void;
  onDelete: (id: number) => void;
}

export function MatchTable({ matches, onRetry, onDelete }: Props) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Played</TableHead>
          <TableHead className={num}>Length</TableHead>
          <TableHead className={num}>Kills</TableHead>
          <TableHead className={num}>Deaths</TableHead>
          <TableHead className={num}>K/D</TableHead>
          <TableHead className={num}>Headshot kills</TableHead>
          <TableHead className={num}>Shots</TableHead>
          <TableHead>Status</TableHead>
          <TableHead><span className="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {matches.length === 0 && (
          <TableRow><TableCell colSpan={9} className="text-muted-foreground">No recorded matches yet.</TableCell></TableRow>
        )}
        {matches.map((m) => {
          const done = m.status === 'done';
          const busy = m.status === 'recording' || m.status === 'analysing';
          return (
            <TableRow key={m.id}>
              <TableCell>{clipTime(m.startedAt)}</TableCell>
              <TableCell className={num}>{m.duration ? playTime(m.duration) : '–'}</TableCell>
              <TableCell className={num}>{done ? m.kills : '–'}</TableCell>
              <TableCell className={num}>{done ? m.deaths : '–'}</TableCell>
              <TableCell className={num}>{done ? (kd(m.kills, m.deaths) ?? '–') : '–'}</TableCell>
              <TableCell className={num}>{done ? m.headshots : '–'}</TableCell>
              <TableCell className={num}>{done ? m.shots : '–'}</TableCell>
              <TableCell title={m.error ?? undefined}>
                {STATUS_LABEL[m.status]}
                {m.error && <span className="block max-w-64 truncate text-xs text-muted-foreground">{m.error}</span>}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {canRetry(m) && <Button size="sm" variant="outline" onClick={() => onRetry(m.id)}>Retry</Button>}{' '}
                {!busy && <Button size="sm" variant="ghost" onClick={() => onDelete(m.id)} aria-label={`Delete match from ${clipTime(m.startedAt)}`}>Delete</Button>}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
