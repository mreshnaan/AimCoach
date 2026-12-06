// The aim range: owns the canvas and the engine session. Pointer positions and frames go straight to the
// engine (refs, no React state); React only re-renders when the overlay changes between drills.
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react';

import type { Mode } from '@/features/train/engine/phases';
import { RangeSession, type Stage } from '@/features/train/engine/session';
import { RangeOverlay } from '@/features/train/RangeOverlay';
import type { Overlay, Result } from '@/features/train/stages';
import { useAnimationFrame } from '@/hooks/useAnimationFrame';
import { errorText } from '@/lib/api';
import type { RawDrills } from '@/lib/types';

export interface RangeHandle {
  start: (mode: Mode) => void;
}

interface Props {
  ref?: Ref<RangeHandle>;
  /** Saves a finished run and returns what the result screen shows. */
  onFinish: (mode: Mode, raw: RawDrills) => Promise<Result>;
}

export function RangeCanvas({ ref, onFinish }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<RangeSession | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>({ kind: 'ready' });
  const finish = useRef(onFinish);
  finish.current = onFinish;

  const onStage = useCallback((stage: Stage) => {
    if (stage === null) return setOverlay(null);
    if (stage.kind === 'intro') return setOverlay(stage);
    setOverlay({ kind: 'saving' });
    finish.current(stage.mode, stage.raw).then(
      (result) => setOverlay({ kind: 'result', result }),
      (e) => setOverlay({ kind: 'error', message: errorText(e), mode: stage.mode }),
    );
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !box.current) return;
    const s = new RangeSession(ctx, onStage);
    session.current = s;
    const observer = new ResizeObserver(([e]) => s.resize(e.contentRect.width, e.contentRect.height, devicePixelRatio || 1));
    observer.observe(box.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !s.live) return;
      s.stop();
      setOverlay({ kind: 'stopped' });
    };
    addEventListener('keydown', onKey);
    return () => {
      observer.disconnect();
      removeEventListener('keydown', onKey);
      s.stop();
      session.current = null;
    };
  }, [onStage]);

  useImperativeHandle(ref, () => ({ start: (mode) => session.current?.start(mode) }), []);
  useAnimationFrame((now) => session.current?.frame(now), overlay === null);

  const track = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    session.current?.pointer(e.clientX - r.left, e.clientY - r.top);
  };

  return (
    <div ref={box} className="relative aspect-video max-h-[72vh] w-full touch-none overflow-hidden rounded-xl border bg-range select-none">
      <canvas
        ref={canvas} className="absolute inset-0 size-full cursor-none" aria-label="Aim range"
        onPointerMove={track} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          track(e);
          session.current?.shoot();
        }}
      />
      {overlay && <RangeOverlay overlay={overlay} onBegin={() => session.current?.begin()} onStart={(m) => session.current?.start(m)} />}
    </div>
  );
}
