// Click to lock the mouse and start; while locked, mouse and keys drive the range; losing the lock (Esc) quits.
// Before the run starts Esc reaches the page, so it quits too.
import { useEffect, useState, type RefObject } from 'react';

import { lockPointer } from '@/features/range/engine/look';
import type { Range } from '@/features/range/engine/range';
import { useLatest } from '@/hooks/useLatest';

interface Handlers {
  /** The lock is held: start the run. */
  onStart: () => void;
  /** Esc: leave the range. */
  onQuit: () => void;
}

export function usePointerLockRun(canvas: RefObject<HTMLCanvasElement | null>, range: RefObject<Range | null>, handlers: Handlers) {
  const [started, setStarted] = useState(false);
  const [lockError, setLockError] = useState(false);
  const on = useLatest(handlers);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let running = false;
    const locked = () => document.pointerLockElement === el;
    const button = (e: MouseEvent, down: boolean) => {
      const r = range.current;
      if (!r || (down && !locked())) return;
      if (e.button === 0) r.trigger(down);
      if (e.button === 2) r.aimDown(down);
    };
    const listeners: [EventTarget, string, (e: Event) => void][] = [
      [el, 'click', () => !running && !locked() && lockPointer(el)?.catch(() => setLockError(true))],
      [document, 'pointerlockerror', () => setLockError(true)],
      [document, 'mousemove', (e) => locked() && range.current?.mouseMove((e as MouseEvent).movementX, (e as MouseEvent).movementY)],
      [document, 'mousedown', (e) => button(e as MouseEvent, true)],
      [document, 'mouseup', (e) => button(e as MouseEvent, false)],
      [document, 'keydown', (e) => {
        const code = (e as KeyboardEvent).code;
        if (code === 'KeyR' && locked()) range.current?.reload();
        if (code === 'Escape' && !running) on.current.onQuit();
      }],
      [document, 'pointerlockchange', () => {
        if (locked() && !running) {
          running = true;
          setStarted(true);
          setLockError(false);
          on.current.onStart();
        } else if (!locked() && running) {
          running = false;
          on.current.onQuit();
        }
      }],
    ];
    for (const [target, type, fn] of listeners) target.addEventListener(type, fn);
    return () => {
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
      if (locked()) document.exitPointerLock();
    };
  }, [canvas, range, on]);

  return { started, lockError };
}
