// The task tiles, grouped like a training menu.
import type { Category, TaskDef } from '@/features/range/tasks/task';
import { cn } from '@/lib/utils';

const CATEGORY: Record<Category, string> = { flick: 'Flick', precision: 'Precision', tracking: 'Tracking', reaction: 'Reaction', scenario: 'Scenarios', recoil: 'Recoil' };
const ORDER: Category[] = ['flick', 'precision', 'tracking', 'reaction', 'scenario', 'recoil'];

interface Props {
  tasks: TaskDef[];
  selected: string;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
}

export function TaskGrid({ tasks, selected, onSelect, onPlay }: Props) {
  const groups = ORDER.map((c) => ({ c, list: tasks.filter((t) => t.category === c) })).filter((g) => g.list.length);
  return (
    <div className="grid gap-6">
      {groups.map(({ c, list }) => (
        <section key={c} className="grid gap-2">
          <h3 className="text-xs tracking-wider text-muted-foreground uppercase">{CATEGORY[c]}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
            {list.map((t) => (
              <button
                key={t.id} type="button" onClick={() => onSelect(t.id)} onDoubleClick={() => onPlay(t.id)}
                className={cn('grid content-start gap-1 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/60',
                  selected === t.id && 'border-primary ring-1 ring-primary')}
              >
                {t.id === 'assessment' && <span className="text-xs tracking-wider text-primary uppercase">Coach test</span>}
                <span className="font-heading text-lg">{t.name}</span>
                <span className="text-sm text-muted-foreground">{t.blurb}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
