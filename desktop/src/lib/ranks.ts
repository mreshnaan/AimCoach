// Aim rank lookups over the rank table the coach report carries.
import type { Rank } from '@/lib/types';

/** Index of the highest rank whose minimum `score` reaches. */
export const rankIndex = (score: number, ranks: Rank[]): number => {
  let i = 0;
  ranks.forEach((r, j) => {
    if (score >= r.min) i = j;
  });
  return i;
};

export const rankOf = (score: number, ranks: Rank[]): Rank => ranks[rankIndex(score, ranks)];

/** 0..1 progress from this rank's minimum to the next one (1000 at the top). */
export const rankProgress = (score: number, ranks: Rank[]): number => {
  const i = rankIndex(score, ranks);
  const lo = ranks[i].min;
  const hi = ranks[i + 1]?.min ?? 1000;
  return Math.max(0, Math.min(1, (score - lo) / (hi - lo || 1)));
};
