// A row of choice buttons (gun, backdrop).
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  items: { id: string; name: string }[];
  selected: string;
  onSelect: (id: string) => void;
}

export function ChoiceRow({ label, items, selected, onSelect }: Props) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {items.map((g) => (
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
