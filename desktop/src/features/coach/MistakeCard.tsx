// One coaching point: what the coach saw, why it matters and what fixes it.
import type { Fix, Mistake } from '@/lib/types';
import { cn } from '@/lib/utils';

const chip = 'rounded-full border px-2.5 py-1 text-[13px] whitespace-nowrap';

interface Props {
  mistake: Pick<Mistake, 'title' | 'saw' | 'why'>;
  fix?: Fix;
  first?: boolean;
}

export function MistakeCard({ mistake, fix, first = false }: Props) {
  return (
    <li className="grid gap-1.5 border-t pt-4 pb-1 first:border-t-0">
      <h3 className="flex items-baseline gap-2.5 text-xl">
        {mistake.title}
        {first && fix && <span className="font-sans text-[13px] font-semibold whitespace-nowrap text-red">Fix first</span>}
      </h3>
      <p><b>What I saw:</b> {mistake.saw}</p>
      <p className="text-muted-foreground">{mistake.why}</p>
      {fix && (
        <>
          <p className="text-teal italic">&ldquo;{fix.cue}&rdquo;</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <span className={cn(chip, 'border-red text-red')}>Aim Coach: {fix.drill}</span>
            {fix.aimlab.map((a) => (
              <span key={a} className={cn(chip, 'border-teal text-teal')}>Aim Lab: {a}</span>
            ))}
            <span className={cn(chip, 'border-muted-foreground')}>Valorant: {fix.valorant.split(':')[0]}</span>
          </div>
        </>
      )}
    </li>
  );
}
