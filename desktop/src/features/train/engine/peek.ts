// Peek drill: an enemy steps out from a wall edge; reaction, headshots and crosshair height are measured.
import { PEEK_COUNT, PEEK_VISIBLE_MS, REF_HEIGHT, type Arena, type Phase } from '@/features/train/engine/phases';

/** Where the enemy is drawn: floor line, figure height, head radius, head centre. */
export interface PeekGeometry { floor: number; fh: number; hr: number; cx: number; hy: number }

const SLIDE_MS = 110;

const nextPeekAt = (a: Arena, now: number) => now + 900 + a.rand() * 1400;

export function peekGeometry(p: Phase, a: Arena, now: number): PeekGeometry {
  const floor = a.H * 0.82;
  const fh = a.H * 0.36;
  const hr = fh * 0.1;
  const wallX = p.side ? a.W * 0.66 : a.W * 0.34;
  const dir = p.side ? -1 : 1;
  const out = Math.min(1, (now - p.shown) / SLIDE_MS);
  return { floor, fh, hr, cx: wallX + dir * hr * 1.6 * out - dir * hr * 0.2, hy: floor - fh + hr };
}

/** Returns false when all peeks are done. */
export function updatePeek(p: Phase, a: Arena, now: number): boolean {
  if (p.state === 'wait' && now >= p.at) {
    if (p.peeks >= PEEK_COUNT) return false;
    p.state = 'show';
    p.side = a.rand() < 0.5 ? 0 : 1;
    p.shown = now;
    // + = crosshair below the head when the enemy appears
    p.offs.push(((a.mouse.y - peekGeometry(p, a, now).hy) * REF_HEIGHT) / a.H);
    p.peeks++;
  } else if (p.state === 'show' && now - p.shown > PEEK_VISIBLE_MS) {
    p.state = 'wait';
    p.at = nextPeekAt(a, now);
  }
  return true;
}

export function peekShot(p: Phase, a: Arena, now: number): void {
  if (p.state !== 'show') return;
  p.shots++;
  const g = peekGeometry(p, a, now);
  const { x, y } = a.mouse;
  const head = Math.hypot(x - g.cx, y - g.hy) <= g.hr;
  const body = Math.abs(x - g.cx) <= g.hr * 1.5 && y > g.hy + g.hr * 0.8 && y < g.floor;
  if (!head && !body) return;
  if (head) p.head++;
  else p.body++;
  p.rts.push(now - p.shown);
  p.state = 'wait';
  p.at = nextPeekAt(a, now);
  p.flash = { x, y, head, t: now };
}
