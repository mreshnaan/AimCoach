// Full-window 3D range for one run. Click to lock the mouse and start; Esc stops the run.
import { useRef } from 'react';

import type { Backdrop } from '@/features/range/engine/scene';
import type { Gun, Pack } from '@/features/range/engine/weapons';
import { usePointerLockRun } from '@/features/range/hooks/usePointerLockRun';
import { useRangeEngine } from '@/features/range/hooks/useRangeEngine';
import { Hud } from '@/features/range/Hud';
import type { Result, TaskDef } from '@/features/range/tasks/task';

interface Props {
  pack: Pack;
  gun: Gun;
  def: TaskDef;
  sens: number;
  backdrop: Backdrop;
  /** null = stopped before the end. */
  onDone: (result: Result | null) => void;
}

export function RangeView({ pack, gun, def, sens, backdrop, onDone }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // the run ends once: by finishing or by quitting
  const ended = useRef(false);
  const end = (result: Result | null) => {
    if (ended.current) return;
    ended.current = true;
    if (document.pointerLockElement) document.exitPointerLock();
    onDone(result);
  };
  const { range, hud } = useRangeEngine(canvas, { pack, gun, sens, backdrop, onFinish: end });
  const { started, lockError } = usePointerLockRun(canvas, range, {
    onStart: () => range.current?.run(def.make({ magazine: gun.stability.magazineSize })),
    onQuit: () => {
      range.current?.stop();
      end(null);
    },
  });

  return (
    <div className="fixed inset-0 z-50 bg-black select-none" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} className="size-full cursor-none" aria-label={`${def.name} range`} />
      <Hud hud={hud} />
      {!started && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/55 text-center">
          <div className="grid max-w-130 gap-3 p-6">
            <h3 className="text-3xl">{def.name}</h3>
            <p className="text-muted-foreground">{def.blurb}</p>
            <p className="text-lg">{lockError ? "Couldn't lock the mouse. Click again to start" : 'Click to start'}</p>
            <p className="text-sm text-muted-foreground">{gun.name} · left click fire · right click aim · R reload · Esc stop</p>
            <p className="text-sm text-muted-foreground">Esc goes back to the task list</p>
          </div>
        </div>
      )}
    </div>
  );
}
