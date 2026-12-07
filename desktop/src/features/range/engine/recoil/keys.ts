// The game recoil tables' building blocks: keyframe curves ([time, value, interp, arrive, leave]) and eased
// values that glide from where they are to a target over a set time.

/** [time, value, 'Linear' | 'Cubic' | 'Constant', arrive tangent, leave tangent]. */
export type Key = [number, number, string, number, number];
export type Keys = Key[];

/** Curve value at `t`, clamped at both ends; `empty` for a curve with no keys. Binary search. */
export function at(keys: Keys, t: number, empty = 0): number {
  const n = keys.length;
  if (n === 0) return empty;
  if (n === 1 || t <= keys[0][0]) return keys[0][1];
  const last = keys[n - 1];
  if (t >= last[0]) return last[1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  const a = keys[lo];
  const b = keys[hi];
  const span = b[0] - a[0];
  const x = span > 0 ? (t - a[0]) / span : 0;
  if (a[2] === 'Linear') return a[1] + (b[1] - a[1]) * x;
  if (a[2] === 'Cubic') {
    // Bezier through the two values, with control points from the leave and arrive tangents
    const c1 = a[1] + (a[4] * span) / 3;
    const c2 = b[1] - (b[3] * span) / 3;
    const y = 1 - x;
    return y * y * y * a[1] + 3 * y * y * x * c1 + 3 * y * x * x * c2 + x * x * x * b[1];
  }
  return a[1];
}

/** Easing kinds by name; anything else jumps to the target. */
const EASE: Record<string, number> = { Linear: 0, QuadraticEaseIn: 1, QuadraticEaseOut: 2, QuadraticEaseInEaseOut: 3 };
export const ease = (name: string): number => EASE[name] ?? 4;

/** A value easing from `from` to `to` over `dur` seconds, with `left` seconds to go. */
export interface Glide {
  from: number;
  to: number;
  left: number;
  dur: number;
  ease: number;
}

export const glide = (v: number): Glide => ({ from: v, to: v, left: 0, dur: 0, ease: 0 });

/** Where the glide is now. */
export function now(g: Glide): number {
  const k = g.dur > 0 ? 1 - g.left / g.dur : 1;
  const span = g.to - g.from;
  switch (g.ease) {
    case 0:
      return g.from + span * k;
    case 1:
      return g.from + span * k * k;
    case 2:
      return g.from + span * (1 - (1 - k) * (1 - k));
    case 3: {
      const d = k + k;
      return g.from + span * (k < 0.5 ? d * d * 0.5 : (2 - (2 - d) * (2 - d)) * 0.5);
    }
    default:
      return g.to;
  }
}

/** Starts gliding from where it is to `to` over `dur` seconds. */
export function glideTo(g: Glide, to: number, dur: number, kind: number): void {
  g.from = now(g);
  g.to = to;
  g.left = dur;
  g.dur = dur;
  g.ease = kind;
}

/** Jumps to `to` (from where it is, with no time to glide). */
export function jumpTo(g: Glide, to: number, kind: number): void {
  g.from = now(g);
  g.to = to;
  g.left = 0;
  g.dur = 0;
  g.ease = kind;
}

/** Share of the glide done, 0..1. */
export const done = (g: Glide): number => (g.dur > 0 ? 1 - g.left / g.dur : 1);

/** Spends up to `dt` of the glide's time left. */
export function spend(g: Glide, dt: number): void {
  g.left = g.left >= dt ? g.left - dt : 0;
}
