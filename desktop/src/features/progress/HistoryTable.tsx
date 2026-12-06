// The latest tests, newest first: each skill and the aim rank.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RankSwatch } from '@/features/progress/RankSwatch';
import { SKILL_NAME } from '@/lib/format';
import { SKILLS, type Rank, type TestRow } from '@/lib/types';

const ROWS = 8;
const num = 'text-right tabular-nums';

export function HistoryTable({ tests, ranks }: { tests: TestRow[]; ranks: Rank[] }) {
  const rows = [...tests].reverse().slice(0, ROWS);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          {SKILLS.map((k) => <TableHead key={k} className={num}>{SKILL_NAME[k].split(' ')[0]}</TableHead>)}
          <TableHead className={num}>Rank</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && (
          <TableRow><TableCell colSpan={7} className="text-muted-foreground">No tests yet.</TableCell></TableRow>
        )}
        {rows.map((t, i) => (
          <TableRow key={t.d + i}>
            <TableCell>{t.d.slice(5)}</TableCell>
            {SKILLS.map((k) => <TableCell key={k} className={num}>{t.skills[k] ?? '–'}</TableCell>)}
            <TableCell className={num}><RankSwatch score={t.overall} ranks={ranks} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
