// Monday..Sunday with each day's focus; pick a day to see its session.
import { DAY_NAMES } from '@/lib/dates';
import type { WeekDay } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Shorter names so seven days fit in a row. */
const SHORT: Record<string, string> = { 'Crosshair placement': 'Placement' };

interface Props {
  week: WeekDay[];
  selected: string;
  today: string;
  onSelect: (date: string) => void;
}

export function WeekStrip({ week, selected, today, onSelect }: Props) {
  return (
    <div className="my-4 grid grid-cols-7 gap-1.5" role="group" aria-label="Days of this week">
      {week.map((d, i) => {
        const isToday = d.date === today;
        return (
          <button
            key={d.date} type="button" aria-pressed={d.date === selected} onClick={() => onSelect(d.date)}
            aria-label={`${DAY_NAMES[i]}${isToday ? ' (today)' : ''}: ${d.focus}${d.trained ? ', trained' : ''}`}
            className={cn(
              'flex min-h-16 flex-col items-start gap-0.5 rounded-lg border bg-card px-2 py-1.5 text-left hover:border-foreground',
              d.date === selected && 'border-red shadow-[inset_0_0_0_1px_var(--red)]',
            )}
          >
            <span className="flex w-full items-center justify-between text-sm font-semibold">
              <span className={cn(isToday && 'text-red')}>{isToday ? 'Today' : DAY_NAMES[i]}</span>
              {d.trained && <span className="text-teal" aria-hidden="true">✓</span>}
            </span>
            <span className="text-xs leading-tight break-words text-muted-foreground">{SHORT[d.focus] ?? d.focus}</span>
          </button>
        );
      })}
    </div>
  );
}
