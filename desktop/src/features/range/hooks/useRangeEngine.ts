// Creates the 3D range on a canvas for the life of the component, keeps it sized, and exposes its HUD state.
import { useEffect, useRef, useState, type RefObject } from 'react';

import { Range, type Hud } from '@/features/range/engine/range';
import type { Backdrop } from '@/features/range/engine/scene';
import type { Gun, Pack } from '@/features/range/engine/weapons';
import type { Result } from '@/features/range/tasks/task';
import { useLatest } from '@/hooks/useLatest';

export interface EngineOptions {
  pack: Pack;
  gun: Gun;
  sens: number;
  backdrop: Backdrop;
  /** The task ran to its end. */
  onFinish: (result: Result) => void;
}

/** One engine per mount: the parent remounts the view (new key) for a new run, so options are read once. */
export function useRangeEngine(canvas: RefObject<HTMLCanvasElement | null>, options: EngineOptions) {
  const range = useRef<Range | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const opts = useLatest(options);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const { pack, gun, sens, backdrop } = opts.current;
    const r = new Range(el, pack, sens, backdrop, setHud, (result) => opts.current.onFinish(result));
    r.setGun(gun);
    range.current = r;
    const resize = new ResizeObserver(() => r.resize());
    resize.observe(el);
    return () => {
      resize.disconnect();
      r.dispose();
      range.current = null;
    };
  }, [canvas, opts]);

  return { range, hud };
}
