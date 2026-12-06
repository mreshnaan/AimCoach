// The hover readout for one test: date, aim score and rank (the swatch carries the rank colour).
import { shortDate } from '@/lib/dates';
import { rankOf } from '@/lib/ranks';
import type { Rank, TestRow } from '@/lib/types';

interface Props {
  test: TestRow;
  ranks: Rank[];
  x: number;
  y: number;
  flip: boolean;
}

export function ChartTooltip({ test, ranks, x, y, flip }: Props) {
  const rank = rankOf(test.overall, ranks);
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-lg border bg-popover px-3 py-2 text-sm shadow-md"
      style={{ left: x, top: y, transform: `translate(${flip ? 'calc(-100% - 12px)' : '12px'}, -50%)` }}
    >
      <div className="text-muted-foreground">{shortDate(test.d)}</div>
      <div className="font-heading text-lg">Aim score {test.overall}</div>
      <div className="flex items-center gap-1.5">
        <i className="size-2.5 rounded-full" style={{ background: rank.colour }} />
        {rank.name}
      </div>
    </div>
  );
}
