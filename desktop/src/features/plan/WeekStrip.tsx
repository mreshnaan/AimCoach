// Monday..Sunday with each day's focus; pick a day to see its session.
import { DAY_NAMES } from '@/lib/dates';
import type { WeekDay } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  week: WeekDay[];
  selected: string;
  today: string;
  onSelect: (date: string) => void;
}

export function WeekStrip({ week, selected, today, onSelect }: Props) {
  return (
    <div className="my-4 grid grid-cols-4 gap-1.5 min-[1100px]:grid-cols-7">
      {week.map((d, i) => (
        <button
          key={d.date} type="button" aria-pressed={d.date === selected} onClick={() => onSelect(d.date)}
          className={cn(
            'min-h-16 rounded-lg border bg-card p-2 text-left text-[13px] hover:border-foreground',
            d.date === selected && 'border-red shadow-[inset_0_0_0_1px_var(--red)]',
          )}
        >
          <b className="block text-sm">
            {DAY_NAMES[i]}
            {d.date === today && <span className="font-medium text-red"> · today</span>}
          </b>
          {d.focus}{d.trained ? ' ✓' : ''}
        </button>
      ))}
    </div>
  );
}
