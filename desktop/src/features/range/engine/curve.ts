// Keyframe curves (Hermite, like the game's weapon data) and spray recovery.

export interface Key {
  t: number;
  v: number;
  interp: 'linear' | 'cubic' | 'constant';
  arrive: number;
  leave: number;
}
export type Curve = Key[];

/** Value of a curve at `t` (clamped at both ends). */
export function curveAt(c: Curve, t: number): number {
  if (c.length === 0) return 0;
  const first = c[0];
  const last = c[c.length - 1];
  if (t <= first.t) return first.v;
  if (t >= last.t) return last.v;
  // binary search for the segment
  let lo = 0;
  let hi = c.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (c[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = c[lo];
  const b = c[hi];
  if (a.interp === 'constant') return a.v;
  const span = b.t - a.t;
  if (span <= 0) return b.v;
  const x = (t - a.t) / span;
  if (a.interp === 'linear') return a.v + (b.v - a.v) * x;
  const m0 = a.leave * span;
  const m1 = b.arrive * span;
  const x2 = x * x;
  const x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * a.v + (x3 - 2 * x2 + x) * m0 + (-2 * x3 + 3 * x2) * b.v + (x3 - x2) * m1;
}

/** Spray progress left after `idle` seconds without shooting: it falls to 0 over recoveryCurve(progress) seconds. */
export function recovered(recovery: Curve, progress: number, idle: number): number {
  if (progress <= 0) return 0;
  if (!(idle > 0)) return progress;
  const full = curveAt(recovery, progress);
  return full <= 0 ? 0 : Math.max(0, progress * (1 - idle / full));
}

/** A flat curve, for built-in guns. */
export const flat = (v: number): Curve => [{ t: 0, v, interp: 'linear', arrive: 0, leave: 0 }];

/** Straight segments through [t, v] points. */
export const lines = (points: [number, number][]): Curve =>
  points.map(([t, v]) => ({ t, v, interp: 'linear', arrive: 0, leave: 0 }));
