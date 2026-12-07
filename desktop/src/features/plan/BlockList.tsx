// The day's session as a tick list. Our own drills (and range tasks the routine names) get a button that opens them
// on the Train tab.
import { BlockRow } from '@/features/plan/BlockRow';
import { DRILL_NAME } from '@/lib/format';
import type { Block, DrillId } from '@/lib/types';
import type { DrillRequest } from '@/stores/useNav';

const drillFor = (block: Block): DrillRequest | undefined => {
  if (block.src !== 'ac' || !block.mins) return undefined;
  if (block.task) return { task: block.task };
  if (block.name === 'Full assessment') return 'full';
  return (Object.keys(DRILL_NAME) as DrillId[]).find((k) => DRILL_NAME[k] === block.name);
};

interface Props {
  blocks: Block[];
  done: string[];
  onToggle: (id: string, done: boolean) => void;
  onStart: (drill: DrillRequest) => void;
}

export function BlockList({ blocks, done, onToggle, onStart }: Props) {
  return (
    <ul className="mt-2">
      {blocks.map((b) => {
        const drill = drillFor(b);
        return (
          <BlockRow
            key={b.id} block={b} done={done.includes(b.id)} onToggle={onToggle}
            onStart={drill ? () => onStart(drill) : undefined}
          />
        );
      })}
    </ul>
  );
}
