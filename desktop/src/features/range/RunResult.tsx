// After a run: the task's numbers, and what the coach made of it.
import { Button } from '@/components/ui/button';
import { drillDetail, drillRecord, testChange } from '@/features/range/resultText';
import type { Saved } from '@/features/range/save';
import type { Result } from '@/features/range/tasks/task';
import { SKILL_NAME } from '@/lib/format';
import { rankOf } from '@/lib/ranks';
import { SKILLS } from '@/lib/types';

interface Props {
  name: string;
  result: Result;
  saved: Saved | null;
  error: string | null;
  onAgain: () => void;
  onMenu: () => void;
  onReport: () => void;
}

function coachLine(saved: Saved): string {
  if (saved.kind === 'test') return testChange(saved.saved);
  if (saved.kind === 'drill') return `${drillDetail(saved.drill, saved.raw)}. Coach score ${saved.saved.score} (${saved.saved.rank.name}). ${drillRecord(saved.saved)}`;
  return saved.bestBefore ? `Best before: ${saved.bestBefore}.` : 'First run of this task.';
}

export function RunResult({ name, result, saved, error, onAgain, onMenu, onReport }: Props) {
  const test = saved?.kind === 'test' ? saved.saved : null;
  return (
    <div className="grid justify-items-center gap-4 rounded-xl border bg-card p-6 text-center">
      <h3 className="text-2xl">{test ? `Aim rank: ${test.rank.name} (${test.overall})` : `${name}: ${result.score}`}</h3>
      <p className="text-muted-foreground">{error ? `Couldn't save this run: ${error}` : saved ? coachLine(saved) : 'Saving…'}</p>
      {test && (
        <div className="grid w-full max-w-2xl grid-cols-[repeat(auto-fit,minmax(7em,1fr))] gap-2.5">
          {SKILLS.map((k) => {
            const v = test.skills[k] ?? 0;
            return (
              <div key={k} className="rounded-lg border bg-background p-2">
                <div className="text-sm text-muted-foreground">{SKILL_NAME[k].split(' ')[0]}</div>
                <div className="flex items-center justify-center gap-1.5 font-heading text-2xl">
                  <i className="size-2.5 rounded-full" style={{ background: rankOf(v, test.ranks).colour }} aria-hidden="true" />
                  {v}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <dl className="grid w-full max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-left">
        {result.lines.map(([k, v], i) => (
          <div key={i} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button size="lg" onClick={onAgain}>Again</Button>
        {test && <Button size="lg" variant="outline" onClick={onReport}>See my coaching report</Button>}
        <Button size="lg" variant="outline" onClick={onMenu}>All tasks</Button>
      </div>
    </div>
  );
}
