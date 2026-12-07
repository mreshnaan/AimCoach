// Pick the gun for the run.
import type { Gun } from '@/features/range/engine/weapons';
import { cn } from '@/lib/utils';

export function GunPicker({ guns, selected, onSelect }: { guns: Gun[]; selected: string; onSelect: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Gun">
      {guns.map((g) => (
        <button
          key={g.id} type="button" role="radio" aria-checked={selected === g.id} onClick={() => onSelect(g.id)}
          className={cn('rounded-lg border px-3 py-1.5 text-sm transition-colors hover:border-primary/60',
            selected === g.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')}
        >
          {g.name}
        </button>
      ))}
    </div>
  );
}
