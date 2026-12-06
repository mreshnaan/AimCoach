// Top bar with the app's tabs.
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';

export interface Tab<Id extends string> {
  id: Id;
  label: string;
}

interface Props<Id extends string> {
  tabs: readonly Tab<Id>[];
  current: Id;
  onSelect: (id: Id) => void;
}

export function AppNav<Id extends string>({ tabs, current, onSelect }: Props<Id>) {
  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-foreground px-[max(4vw,16px)] py-3 text-background">
      <h1 className="flex items-center gap-2.5 text-[26px]">
        <Logo />
        Aim Coach
      </h1>
      <nav className="flex flex-wrap gap-1" aria-label="Sections">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={t.id === current ? 'page' : undefined}
            onClick={() => onSelect(t.id)}
            className={cn(
              'rounded-md px-3.5 py-2.5 font-semibold opacity-75 transition hover:bg-background/10 hover:opacity-100',
              'focus-visible:outline-3 focus-visible:outline-teal',
              t.id === current && 'bg-red text-white opacity-100 hover:bg-red',
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
