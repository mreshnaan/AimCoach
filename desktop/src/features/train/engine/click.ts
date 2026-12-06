// Flick and precision drills: place targets, score clicks, classify misses as over- or undershoots.
import { minDim, type Arena, type Phase } from '@/features/train/engine/phases';

const SPAWN_TRIES = 20;
/** Flick targets appear at least this share of the width away from the last one. */
const FLICK_MIN_JUMP = 0.22;

export function spawnTarget(p: Phase, a: Arena, now: number): void {
  const r = p.k === 'flick' ? minDim(a) * 0.04 : minDim(a) * 0.019;
  const margin = r + 12;
  const prev = p.target;
  const rand = (lo: number, hi: number) => lo + a.rand() * (hi - lo);
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < SPAWN_TRIES; tries++) {
    if (p.k === 'precision' && prev) {
      // precision: the next target is a short hop from the last
      const angle = a.rand() * Math.PI * 2;
      const d = minDim(a) * rand(0.06, 0.18);
      x = Math.max(margin, Math.min(a.W - margin, prev.x + Math.cos(angle) * d));
      y = Math.max(margin, Math.min(a.H - margin, prev.y + Math.sin(angle) * d));
    } else {
      x = rand(margin, a.W - margin);
      y = rand(margin, a.H - margin);
    }
    if (!prev || p.k !== 'flick' || Math.hypot(x - prev.x, y - prev.y) >= a.W * FLICK_MIN_JUMP) break;
  }
  p.target = { x, y, r, born: now, sx: a.mouse.x, sy: a.mouse.y };
}

/** A click in a flick or precision phase. */
export function clickShot(p: Phase, a: Arena, now: number): void {
  const t = p.target;
  if (!t) return;
  p.shots++;
  const { x, y } = a.mouse;
  if (Math.hypot(x - t.x, y - t.y) <= t.r) {
    p.hits++;
    p.times.push(now - t.born);
    spawnTarget(p, a, now);
    return;
  }
  // project the miss onto the start->target line: past the target = overshoot
  const dx = t.x - t.sx;
  const dy = t.y - t.sy;
  const len = Math.hypot(dx, dy) || 1;
  const along = ((x - t.sx) * dx + (y - t.sy) * dy) / len;
  if (along > len) p.over++;
  else p.under++;
}
