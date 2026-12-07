import { drillDetail, drillRecord, testChange } from '@/features/range/resultText';
import type { SavedTest } from '@/lib/types';

const gold = { min: 500, name: 'Gold', colour: '#d19a1a' };
const saved = (overall: number, previous: number | null): SavedTest => ({ skills: {}, overall, rank: gold, previous, ranks: [gold] });

describe('result text', () => {
  it('compares with the last test', () => {
    expect(testChange(saved(541, null))).toBe('Your coach has written your report.');
    expect(testChange(saved(541, 529))).toBe('Up 12 from your last test.');
    expect(testChange(saved(500, 541))).toBe('Down 41 from your last test.');
  });

  it('describes each drill like the browser app', () => {
    expect(drillDetail('flick', { flick: { acc: 0.74, t: 610, sd: 0, over: 6, under: 2, hits: 0, shots: 0 } }))
      .toBe('74% accuracy · 610 ms a target · 6 over, 2 short');
    expect(drillDetail('tracking', { tracking: { on: 0.52 } })).toBe('On target 52%');
    expect(drillDetail('peek', { peek: { rt: 395, head: 0.38, offN: -42.4, offAbs: 48, hits: 7, peeks: 8 } }))
      .toBe('Head 38% · 395 ms · crosshair 42 px high');
  });

  it('notes personal bests', () => {
    expect(drillRecord({ score: 600, rank: gold, bestBefore: 0 })).toBe('');
    expect(drillRecord({ score: 600, rank: gold, bestBefore: 550 })).toBe('New best!');
    expect(drillRecord({ score: 500, rank: gold, bestBefore: 550 })).toBe('Best: 550.');
  });
});
