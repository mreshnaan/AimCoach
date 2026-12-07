// The task tiles, grouped like a training menu.
import type { Category, TaskDef } from '@/features/range/tasks/task';
import { cn } from '@/lib/utils';

const CATEGORY: Record<Category, string> = { flick: 'Flick', precision: 'Precision', tracking: 'Tracking', reaction: 'Reaction', recoil: 'Recoil' };

interface Props {
  tasks: TaskDef[];
  selected: string;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
}

export function TaskGrid({ tasks, selected, onSelect, onPlay }: Props) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
      {tasks.map((t) => (
        <button
          key={t.id} type="button" onClick={() => onSelect(t.id)} onDoubleClick={() => onPlay(t.id)}
          className={cn('grid gap-1 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/60',
            selected === t.id && 'border-primary ring-1 ring-primary')}
        >
          <span className="text-xs tracking-wider text-muted-foreground uppercase">{t.id === 'assessment' ? 'Coach test' : CATEGORY[t.category]}</span>
          <span className="font-heading text-lg">{t.name}</span>
          <span className="text-sm text-muted-foreground">{t.blurb}</span>
        </button>
      ))}
    </div>
  );
}
