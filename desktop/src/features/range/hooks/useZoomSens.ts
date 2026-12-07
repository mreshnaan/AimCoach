// The ADS and scoped sensitivity multipliers, kept on this computer.
import { useCallback, useState } from 'react';

import { SAME_FEEL, type ZoomSens } from '@/features/range/engine/look';

const KEY = 'aimcoach.range.zoomSens';

function load(): ZoomSens {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ZoomSens> | null;
    const ok = (n: unknown) => typeof n === 'number' && n > 0 && n <= 5;
    return { ads: ok(v?.ads) ? v!.ads! : 1, scoped: ok(v?.scoped) ? v!.scoped! : 1 };
  } catch {
    return { ...SAME_FEEL };
  }
}

export function useZoomSens(): [ZoomSens, (z: ZoomSens) => void] {
  const [zoom, setZoom] = useState(load);
  const save = useCallback((z: ZoomSens) => {
    setZoom(z);
    localStorage.setItem(KEY, JSON.stringify(z));
  }, []);
  return [zoom, save];
}
