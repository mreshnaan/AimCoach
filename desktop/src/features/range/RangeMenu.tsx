// Before a run: task tiles, gun, background and the play button.
import { Button } from '@/components/ui/button';
import { ChoiceRow } from '@/features/range/ChoiceRow';
import { BACKDROPS, type Backdrop } from '@/features/range/engine/scene';
import type { Gun, Pack } from '@/features/range/engine/weapons';
import { DEFAULT_SENS } from '@/features/range/hooks/useRangeSetup';
import { TaskGrid } from '@/features/range/TaskGrid';
import { TASKS } from '@/features/range/tasks/index';
import type { TaskDef } from '@/features/range/tasks/task';

interface Props {
  pack: Pack | null;
  def: TaskDef;
  gun: Gun | undefined;
  backdrop: Backdrop;
  sens: number | null;
  note?: string;
  onTask: (id: string) => void;
  onGun: (id: string) => void;
  onBackdrop: (id: string) => void;
  onPlay: (id?: string) => void;
}

export function RangeMenu({ pack, def, gun, backdrop, sens, note, onTask, onGun, onBackdrop, onPlay }: Props) {
  const suggested = def.gun && (pack?.guns.find((g) => g.id === def.gun)?.name ?? def.gun);
  return (
    <>
      {note && <p className="text-muted-foreground">{note}</p>}
      <TaskGrid tasks={TASKS} selected={def.id} onSelect={onTask} onPlay={onPlay} />
      <div className="grid gap-2">
        <h3 className="text-lg">Gun {suggested && <span className="text-sm text-muted-foreground">({suggested} suggested for this task)</span>}</h3>
        {pack && <ChoiceRow label="Gun" items={pack.guns} selected={gun?.id ?? ''} onSelect={onGun} />}
        {pack && !pack.imported && (
          <p className="text-sm text-muted-foreground">
            No weapon pack imported: using a built-in rifle. Run <code>node tools/import-weapon-pack.mjs</code> to add the guns.
          </p>
        )}
      </div>
      <div className="grid gap-2">
        <h3 className="text-lg">Background</h3>
        <ChoiceRow label="Background" items={BACKDROPS} selected={backdrop} onSelect={onBackdrop} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button size="lg" disabled={!pack} onClick={() => onPlay()}>Play {def.name}</Button>
        <span className="text-sm text-muted-foreground">
          Sensitivity {sens ?? DEFAULT_SENS}{sens === null && ' (set your in-game sensitivity on the Coach screen)'} · Esc stops a run
        </span>
      </div>
    </>
  );
}
