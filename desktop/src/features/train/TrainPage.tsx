import { useEffect, useRef } from 'react';

import { DrillPicker } from '@/features/train/DrillPicker';
import type { Mode } from '@/features/train/engine/phases';
import { RangeCanvas, type RangeHandle } from '@/features/train/RangeCanvas';
import type { Result } from '@/features/train/stages';
import { api } from '@/lib/api';
import type { RawDrills } from '@/lib/types';
import { useNav } from '@/stores/useNav';

async function saveRun(mode: Mode, raw: RawDrills): Promise<Result> {
  if (mode === 'full') return { kind: 'test', saved: await api.saveTest(raw) };
  return { kind: 'drill', drill: mode, raw, saved: await api.saveDrill(mode, raw) };
}

export function TrainPage() {
  const range = useRef<RangeHandle>(null);
  const takeDrill = useNav((s) => s.takeDrill);

  // a drill asked for from the Coach or Plan screen
  useEffect(() => {
    const drill = takeDrill();
    if (drill) range.current?.start(drill);
  }, [takeDrill]);

  return (
    <section>
      <h2 className="text-[clamp(26px,3.4vw,38px)]">Aim range</h2>
      <p className="mt-1.5 text-muted-foreground">
        Full assessment: four drills, about 90 seconds. Use your normal mouse and play full screen if you can. Single
        drills work as training and count toward your plan.
      </p>
      <DrillPicker onPick={(m) => range.current?.start(m)} />
      <RangeCanvas ref={range} onFinish={saveRun} />
      <p className="mt-2.5 text-sm text-muted-foreground">
        Press Esc to stop a run. The range measures misses, how far you overshoot or stop short, reaction time and how
        high your crosshair rests.
      </p>
    </section>
  );
}
