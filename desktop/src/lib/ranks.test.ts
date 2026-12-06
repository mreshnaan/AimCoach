import { rankIndex, rankOf, rankProgress } from '@/lib/ranks';
import type { Rank } from '@/lib/types';

const RANKS: Rank[] = [
  { min: 0, name: 'Iron', colour: '#7a7d80' },
  { min: 500, name: 'Gold', colour: '#d19a1a' },
  { min: 600, name: 'Platinum', colour: '#1f9e9a' },
];

describe('ranks', () => {
  it('finds the rank for a score', () => {
    expect(rankIndex(499, RANKS)).toBe(0);
    expect(rankOf(541, RANKS).name).toBe('Gold');
  });

  it('measures progress to the next rank', () => {
    expect(rankProgress(550, RANKS)).toBeCloseTo(0.5);
    expect(rankProgress(800, RANKS)).toBeCloseTo(0.5); // top rank runs to 1000
  });
});
