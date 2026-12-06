// The last 28 days: darker squares for days with more blocks done.
import type { Streak } from '@/lib/types';

const MAX_SHADE = 6;

export function StreakGrid({ streak }: { streak: Streak }) {
  const { days, trainingDays, current } = streak;
  return (
    <>
      <div className="mt-2.5 grid grid-cols-14 gap-1" aria-hidden="true">
        {days.map(([key, n]) => (
          <i
            key={key} title={key} className="aspect-square rounded-[3px] bg-foreground/8"
            style={n ? { background: `color-mix(in srgb, var(--teal) ${30 + Math.min(n, MAX_SHADE) * 12}%, transparent)` } : undefined}
          />
        ))}
      </div>
      <p className="mt-2.5 text-sm text-muted-foreground">
        {trainingDays} training days in the last 4 weeks. Current streak: {current} day{current === 1 ? '' : 's'}.
      </p>
    </>
  );
}
