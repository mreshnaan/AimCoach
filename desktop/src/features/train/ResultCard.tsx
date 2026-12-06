// The result after a full assessment (rank + one tile per skill) or a single drill (score + detail).
import { drillDetail, drillRecord, testChange } from '@/features/train/resultText';
import type { Result } from '@/features/train/stages';
import { DRILL_NAME, SKILL_NAME } from '@/lib/format';
import { rankOf } from '@/lib/ranks';
import { SKILLS } from '@/lib/types';

export function resultTitle(result: Result): string {
  if (result.kind === 'test') return `Aim rank: ${result.saved.rank.name} (${result.saved.overall})`;
  return `${DRILL_NAME[result.drill]}: ${result.saved.score} (${result.saved.rank.name})`;
}

export function ResultCard({ result }: { result: Result }) {
  if (result.kind === 'drill') {
    const detail = drillDetail(result.drill, result.raw);
    return <p className="text-muted-foreground">{detail}.{' '}{drillRecord(result.saved)}</p>;
  }
  const { saved } = result;
  return (
    <>
      <p className="text-muted-foreground">{testChange(saved)}</p>
      <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(7em,1fr))] gap-2.5">
        {SKILLS.map((k) => {
          const v = saved.skills[k] ?? 0;
          return (
            <div key={k} className="rounded-lg border bg-card p-2">
              <div className="text-sm text-muted-foreground">{SKILL_NAME[k].split(' ')[0]}</div>
              <div className="flex items-center justify-center gap-1.5 font-heading text-2xl">
                <i className="size-2.5 rounded-full" style={{ background: rankOf(v, saved.ranks).colour }} aria-hidden="true" />
                {v}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
