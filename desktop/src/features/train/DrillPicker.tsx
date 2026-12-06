// The full assessment and the four single drills.
import { Button } from '@/components/ui/button';
import type { Mode } from '@/features/train/engine/phases';
import { DRILL_NAME } from '@/lib/format';
import type { DrillId } from '@/lib/types';

const DRILLS = Object.keys(DRILL_NAME) as DrillId[];

export function DrillPicker({ onPick }: { onPick: (mode: Mode) => void }) {
  return (
    <div className="my-3.5 flex flex-wrap gap-2">
      <Button size="lg" onClick={() => onPick('full')}>Full assessment</Button>
      {DRILLS.map((d) => (
        <Button key={d} size="lg" variant="outline" onClick={() => onPick(d)}>{DRILL_NAME[d]}</Button>
      ))}
    </div>
  );
}
