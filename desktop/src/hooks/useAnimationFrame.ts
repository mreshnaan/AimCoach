// Calls `onFrame(now)` every animation frame while `active`. The callback can change between renders.
import { useEffect, useRef } from 'react';

export function useAnimationFrame(onFrame: (now: number) => void, active: boolean): void {
  const latest = useRef(onFrame);
  latest.current = onFrame;

  useEffect(() => {
    if (!active) return;
    let id = requestAnimationFrame(function loop(now) {
      latest.current(now);
      id = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(id);
  }, [active]);
}
