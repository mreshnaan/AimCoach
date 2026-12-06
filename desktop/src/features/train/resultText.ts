// The words on the result screen after a drill or a full assessment.
import { msec, pct } from '@/lib/format';
import type { DrillId, RawDrills, SavedDrill, SavedTest } from '@/lib/types';

/** "Up 12 from your last test." or a first-test line. */
export function testChange(saved: SavedTest): string {
  if (saved.previous === null) return 'Your coach has written your report.';
  const diff = saved.overall - saved.previous;
  return `${diff >= 0 ? 'Up' : 'Down'} ${Math.abs(diff)} from your last test.`;
}

/** What the drill measured, e.g. "74% accuracy · 610 ms a target · 6 over, 2 short". */
export function drillDetail(drill: DrillId, raw: RawDrills): string {
  if (drill === 'tracking' && raw.tracking) return `On target ${pct(raw.tracking.on)}`;
  if (drill === 'peek' && raw.peek) {
    const { head, rt, offN } = raw.peek;
    return `Head ${pct(head)} · ${msec(rt)} · crosshair ${Math.round(Math.abs(offN))} px ${offN > 0 ? 'low' : 'high'}`;
  }
  const c = drill === 'flick' ? raw.flick : raw.precision;
  return c ? `${pct(c.acc)} accuracy · ${msec(c.t)} a target · ${c.over} over, ${c.under} short` : '';
}

export function drillRecord(saved: SavedDrill): string {
  if (!saved.bestBefore) return '';
  return saved.score > saved.bestBefore ? 'New best!' : `Best: ${saved.bestBefore}.`;
}
