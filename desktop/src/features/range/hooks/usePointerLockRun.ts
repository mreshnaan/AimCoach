// The run's mouse lock: click (or Tab) locks the mouse and plays; Esc frees it and pauses (browsers always free the
// mouse on Esc). While playing: WASD moves, Shift walks, Ctrl or C crouches, Space jumps, R reloads. While paused:
// Tab resumes, T restarts, Q quits. Before the first lock, Esc leaves the range.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { lockPointer } from '@/features/range/engine/look';
import type { Range } from '@/features/range/engine/range';
import { useLatest } from '@/hooks/useLatest';

export type Phase = 'ready' | 'running' | 'paused';

interface Handlers {
  /** First lock: start the run. */
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function usePointerLockRun(canvas: RefObject<HTMLCanvasElement | null>, range: RefObject<Range | null>, handlers: Handlers) {
  const [phase, setPhaseState] = useState<Phase>('ready');
  const [lockError, setLockError] = useState(false);
  const phaseRef = useRef<Phase>('ready');
  const on = useLatest(handlers);

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  /** Asks for the mouse lock; call from a click or key press. */
  const lock = useCallback(() => {
    const el = canvas.current;
    if (el && document.pointerLockElement !== el) lockPointer(el)?.catch(() => setLockError(true));
  }, [canvas]);

  const restart = useCallback(() => {
    on.current.onRestart();
    setPhase('ready');
    lock();
  }, [on, lock, setPhase]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const locked = () => document.pointerLockElement === el;
    const button = (e: MouseEvent, down: boolean) => {
      const r = range.current;
      if (!r || (down && !locked())) return;
      if (e.button === 0) r.trigger(down);
      if (e.button === 2) r.aimDown(down);
    };
    const key = (e: KeyboardEvent) => {
      if (locked()) {
        // crouch is Ctrl: keep Ctrl+R / Ctrl+W from reloading or closing the page
        if (range.current?.moveKey(e.code, true) || e.ctrlKey || e.code === 'Tab' || e.code === 'Space') e.preventDefault();
        if (e.code === 'KeyR') range.current?.reload();
        return;
      }
      const p = phaseRef.current;
      if (p === 'ready' && e.code === 'Escape') on.current.onQuit();
      if (p !== 'paused') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        lock();
      }
      if (e.code === 'KeyT') restart();
      if (e.code === 'KeyQ') on.current.onQuit();
    };
    const lockChange = () => {
      const p = phaseRef.current;
      if (locked()) {
        setLockError(false);
        setPhase('running');
        if (p === 'ready') on.current.onStart();
        else if (p === 'paused') on.current.onResume();
      } else if (p === 'running') {
        setPhase('paused');
        on.current.onPause();
      }
    };
    const listeners: [EventTarget, string, (e: Event) => void][] = [
      [el, 'click', () => phaseRef.current !== 'running' && lock()],
      [document, 'pointerlockerror', () => setLockError(true)],
      [document, 'mousemove', (e) => locked() && range.current?.mouseMove((e as MouseEvent).movementX, (e as MouseEvent).movementY)],
      [document, 'mousedown', (e) => button(e as MouseEvent, true)],
      [document, 'mouseup', (e) => button(e as MouseEvent, false)],
      [document, 'keydown', (e) => key(e as KeyboardEvent)],
      [document, 'keyup', (e) => range.current?.moveKey((e as KeyboardEvent).code, false)],
      [window, 'blur', () => range.current?.releaseKeys()],
      [document, 'pointerlockchange', lockChange],
    ];
    for (const [target, type, fn] of listeners) target.addEventListener(type, fn);
    return () => {
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
      if (locked()) document.exitPointerLock();
    };
  }, [canvas, range, on, lock, restart, setPhase]);

  return { phase, lockError, lock, restart };
}
