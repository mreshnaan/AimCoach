// A finished phase's measurements, in the shape the coach scores (RawDrills).
import type { Phase } from '@/features/train/engine/phases';
import type { ClickStats, PeekStats, TrackStats } from '@/lib/types';

export const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/** Population standard deviation. */
export const stdev = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};

/** No hits: score as if each target took this long / each reaction took this long. */
const NO_TIME_MS = 1600;
const NO_REACTION_MS = 900;

export function clickStats(p: Phase): ClickStats {
  return {
    acc: p.shots ? p.hits / p.shots : 0, t: mean(p.times) || NO_TIME_MS, sd: stdev(p.times),
    over: p.over, under: p.under, hits: p.hits, shots: p.shots,
  };
}

export const trackStats = (p: Phase): TrackStats => ({ on: p.total ? p.on / p.total : 0 });

export function peekStats(p: Phase): PeekStats {
  return {
    rt: mean(p.rts) || NO_REACTION_MS, head: p.head / (p.peeks || 1), offN: mean(p.offs),
    offAbs: mean(p.offs.map(Math.abs)), hits: p.head + p.body, peeks: p.peeks,
  };
}

export function summarise(p: Phase): ClickStats | TrackStats | PeekStats {
  if (p.k === 'tracking') return trackStats(p);
  if (p.k === 'peek') return peekStats(p);
  return clickStats(p);
}
