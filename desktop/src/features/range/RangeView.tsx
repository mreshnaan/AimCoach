// Full-window 3D range for one run. Click to lock the mouse and start; Esc (mouse unlocked) stops the run.
import { useEffect, useRef, useState } from 'react';

import { lockPointer } from '@/features/range/engine/look';
import { Range, type Hud as HudState } from '@/features/range/engine/range';
import type { Backdrop } from '@/features/range/engine/scene';
import type { Gun, Pack } from '@/features/range/engine/weapons';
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
  const range = useRef<Range | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [started, setStarted] = useState(false);
  const [lockError, setLockError] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const el = canvas.current!;
    let finished = false;
    const r = new Range(el, pack, sens, backdrop, setHud, (result) => {
      finished = true;
      document.exitPointerLock();
      done.current(result);
    });
    r.setGun(gun);
    range.current = r;
    const locked = () => document.pointerLockElement === el;
    const move = (e: MouseEvent) => locked() && r.mouseMove(e.movementX, e.movementY);
    const down = (e: MouseEvent) => {
      if (!locked()) return;
      if (e.button === 0) r.trigger(true);
      if (e.button === 2) r.aimDown(true);
    };
    const up = (e: MouseEvent) => {
      if (e.button === 0) r.trigger(false);
      if (e.button === 2) r.aimDown(false);
    };
    let runStarted = false;
    const quit = () => {
      if (finished) return;
      finished = true;
      r.stop();
      done.current(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' && locked()) r.reload();
      // before the run starts the mouse is free, so Esc reaches the page: leave the range
      if (e.code === 'Escape' && !runStarted) quit();
    };
    // the run starts when the lock is actually held, and stops when it is lost (Esc)
    const lockChange = () => {
      if (locked() && !runStarted && !finished) {
        runStarted = true;
        setStarted(true);
        setLockError(false);
        r.run(def.make({ magazine: gun.stability.magazineSize }));
      } else if (!locked() && runStarted) quit();
    };
    const lockFailed = () => setLockError(true);
    const click = () => {
      if (!runStarted && !locked()) lockPointer(el)?.catch(lockFailed);
    };
    el.addEventListener('click', click);
    document.addEventListener('pointerlockerror', lockFailed);
    const resize = new ResizeObserver(() => r.resize());
    resize.observe(el);
    document.addEventListener('mousemove', move);
    document.addEventListener('mousedown', down);
    document.addEventListener('mouseup', up);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerlockchange', lockChange);
    return () => {
      resize.disconnect();
      el.removeEventListener('click', click);
      document.removeEventListener('pointerlockerror', lockFailed);
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mousedown', down);
      document.removeEventListener('mouseup', up);
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerlockchange', lockChange);
      if (document.pointerLockElement === el) document.exitPointerLock();
      r.dispose();
      range.current = null;
    };
    // one Range per run: the parent remounts this view for a new run
  }, []);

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
