// Personal bests per Aim Lab task: first logged score, best score and the change.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { thousands } from '@/lib/format';
import type { Best } from '@/lib/progress';
import { cn } from '@/lib/utils';

const num = 'text-right tabular-nums';

export function BestsTable({ bests }: { bests: Best[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Aim Lab task</TableHead>
          <TableHead className={num}>First</TableHead>
          <TableHead className={num}>Best</TableHead>
          <TableHead className={num}>Change</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {bests.length === 0 && (
          <TableRow><TableCell colSpan={4} className="text-muted-foreground">No Aim Lab runs logged yet.</TableCell></TableRow>
        )}
        {bests.map((b) => (
          <TableRow key={b.task}>
            <TableCell>{b.task}</TableCell>
            <TableCell className={num}>{thousands(b.first)}</TableCell>
            <TableCell className={num}>{thousands(b.best)}</TableCell>
            <TableCell className={cn(num, b.change > 0 ? 'font-semibold' : 'text-muted-foreground')}>
              {b.change > 0 ? '+' : ''}{Math.round(b.change * 100)}%
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
