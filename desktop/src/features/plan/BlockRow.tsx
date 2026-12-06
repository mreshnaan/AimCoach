// One block of the day's session: tick box, minutes, where to play it, what to do and the target.
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SourceTag } from '@/features/plan/SourceTag';
import type { Block } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  block: Block;
  done: boolean;
  onToggle: (id: string, done: boolean) => void;
  onStart?: () => void;
}

export function BlockRow({ block, done, onToggle, onStart }: Props) {
  return (
    <li className="grid grid-cols-[44px_5.5em_minmax(0,1fr)] items-start gap-3 border-t py-3.5 first:border-t-0">
      <Checkbox
        checked={done} onCheckedChange={(checked) => onToggle(block.id, checked)} aria-label={`Done: ${block.name}`}
        className="mt-0.5 size-6.5 data-checked:border-teal data-checked:bg-teal"
      />
      <div className="font-heading text-[22px] whitespace-nowrap">{block.mins ? `${block.mins} min` : ''}</div>
      <div className={cn(done && 'line-through opacity-55')}>
        <div>
          <SourceTag src={block.src} />
          <b>{block.name}</b>
        </div>
        <div className="text-sm">{block.note}</div>
        {block.target && <div className="text-sm font-semibold text-teal">{block.target}</div>}
        {onStart && <Button size="sm" variant="outline" className="mt-1.5" onClick={onStart}>Start drill</Button>}
      </div>
    </li>
  );
}
