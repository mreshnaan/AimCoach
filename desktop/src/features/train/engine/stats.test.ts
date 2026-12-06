import { newPhase } from '@/features/train/engine/phases';
import { mean, stdev, summarise } from '@/features/train/engine/stats';

describe('drill stats (same formulas as the browser app)', () => {
  it('mean and population sd', () => {
    expect(mean([])).toBe(0);
    expect(mean([400, 600])).toBe(500);
    expect(stdev([400, 600])).toBe(100);
  });

  it('click drills: accuracy, time a target, misses', () => {
    const p = { ...newPhase('flick', 0), hits: 3, shots: 4, times: [500, 600, 700], over: 1, under: 0 };
    expect(summarise(p)).toEqual({ acc: 0.75, t: 600, sd: Math.sqrt(20000 / 3), over: 1, under: 0, hits: 3, shots: 4 });
  });

  it('click drills with no hits count as slow', () => {
    expect(summarise({ ...newPhase('precision', 0), shots: 2 })).toMatchObject({ acc: 0, t: 1600, sd: 0 });
  });

  it('tracking: share of time on target', () => {
    expect(summarise({ ...newPhase('tracking', 0), on: 300, total: 1200 })).toEqual({ on: 0.25 });
    expect(summarise(newPhase('tracking', 0))).toEqual({ on: 0 });
  });

  it('peek: reaction, headshots and crosshair height', () => {
    const p = { ...newPhase('peek', 0), rts: [350, 450], head: 1, body: 1, peeks: 4, offs: [40, -20] };
    expect(summarise(p)).toEqual({ rt: 400, head: 0.25, offN: 10, offAbs: 30, hits: 2, peeks: 4 });
    expect(summarise(newPhase('peek', 0))).toMatchObject({ rt: 900, head: 0, offN: 0 });
  });
});
