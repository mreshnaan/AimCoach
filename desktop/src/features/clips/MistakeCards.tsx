// The video's biggest mistakes: what it showed, what to do instead, and range drills that train it.
import { Button } from '@/components/ui/button';
import { TASKS } from '@/features/range/tasks/index';
import type { VideoMistake } from '@/lib/types';

const taskName = (id: string) => TASKS.find((t) => t.id === id)?.name ?? id;

export function MistakeCards({ mistakes, onDrill }: { mistakes: VideoMistake[]; onDrill: (task: string) => void }) {
  if (mistakes.length === 0) {
    return <p className="text-muted-foreground">Nothing stands out in this video. Keep playing like this, or import a longer one (a full match says more).</p>;
  }
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {mistakes.map((m, i) => (
        <li key={m.id} className="grid content-start gap-2 rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Mistake {i + 1}</p>
          <h4 className="text-xl">{m.title}</h4>
          <p className="text-sm">{m.detail}</p>
          <p className="text-sm"><span className="font-medium">Fix: </span>{m.fix}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {m.drills.map((d) => (
              <Button key={d} size="sm" variant="outline" onClick={() => onDrill(d)}>Train: {taskName(d)}</Button>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
