// The latest Aim Lab runs, newest first, each with a delete button.
import { XIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { thousands } from '@/lib/format';
import type { LogRow } from '@/lib/types';

interface Props {
  logs: LogRow[];
  onDelete: (id: number) => void;
}

export function RecentLogs({ logs, onDelete }: Props) {
  return (
    <Table>
      <TableBody>
        {logs.length === 0 && <TableRow><TableCell className="text-muted-foreground">Nothing logged yet.</TableCell></TableRow>}
        {logs.map((l) => (
          <TableRow key={l.id}>
            <TableCell>{l.d.slice(5)}</TableCell>
            <TableCell>{l.task}</TableCell>
            <TableCell className="text-right tabular-nums">{thousands(l.score)}</TableCell>
            <TableCell className="w-10 text-right">
              <Button variant="ghost" size="icon-sm" aria-label={`Delete ${l.task} ${l.d}`} onClick={() => onDelete(l.id)}>
                <XIcon />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
