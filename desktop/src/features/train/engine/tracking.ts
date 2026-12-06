// Tracking drill: a target strafes left and right; time on target is measured.
import { minDim, type Arena, type Phase } from '@/features/train/engine/phases';

/** Ignore the first second while the player finds the target. */
const SETTLE_S = 1;
const EDGE = 10;

export function startTracking(p: Phase, a: Arena, now: number): void {
  p.mover = { x: a.W / 2, y: a.H * 0.45, r: minDim(a) * 0.035, vx: a.W * 0.35, turnAt: now + 600 };
}

export const onMover = (p: Phase, a: Arena): boolean =>
  !!p.mover && Math.hypot(a.mouse.x - p.mover.x, a.mouse.y - p.mover.y) <= p.mover.r;

export function updateTracking(p: Phase, a: Arena, now: number, dt: number, elapsed: number): void {
  const t = p.mover;
  if (!t) return;
  if (now > t.turnAt) {
    t.vx = (a.rand() < 0.5 ? -1 : 1) * a.W * (0.22 + a.rand() * 0.33);
    t.turnAt = now + 300 + a.rand() * 900;
  }
  t.x += (t.vx * dt) / 1000;
  t.y = a.H * 0.45 + Math.sin(now / 700) * a.H * 0.08;
  if (t.x < t.r + EDGE || t.x > a.W - t.r - EDGE) {
    t.vx *= -1;
    t.x = Math.max(t.r + EDGE, Math.min(a.W - t.r - EDGE, t.x));
  }
  if (elapsed > SETTLE_S) {
    p.total += dt;
    if (onMover(p, a)) p.on += dt;
  }
}
