import { clickShot, spawnTarget } from '@/features/train/engine/click';
import { newPhase, type Arena } from '@/features/train/engine/phases';
import { peekGeometry, peekShot, updatePeek } from '@/features/train/engine/peek';
import { startTracking, updateTracking } from '@/features/train/engine/tracking';

const arena = (rand = () => 0.5): Arena => ({ W: 1000, H: 600, mouse: { x: 0, y: 0 }, rand });

describe('click drills', () => {
  it('counts a hit, its time, and puts up the next target', () => {
    const a = arena();
    const p = newPhase('flick', 0);
    spawnTarget(p, a, 0);
    const first = p.target!;
    a.mouse = { x: first.x, y: first.y };
    clickShot(p, a, 420);
    expect([p.hits, p.shots, p.times]).toEqual([1, 1, [420]]);
    expect(p.target!.born).toBe(420);
  });

  it('splits misses into overshoots and stop-shorts along the flick', () => {
    const a = arena();
    const p = newPhase('flick', 0);
    p.target = { x: 500, y: 300, r: 20, born: 0, sx: 100, sy: 300 }; // flick from the left
    a.mouse = { x: 560, y: 300 };
    clickShot(p, a, 100); // past the target
    a.mouse = { x: 400, y: 300 };
    clickShot(p, a, 200); // short of it
    expect([p.over, p.under, p.hits, p.shots]).toEqual([1, 1, 0, 2]);
  });
});

describe('tracking', () => {
  it('measures time on target after the first second', () => {
    const a = arena();
    const p = newPhase('tracking', 0);
    startTracking(p, a, 0);
    a.mouse = { x: p.mover!.x, y: p.mover!.y };
    updateTracking(p, a, 500, 16, 0.5); // still settling
    expect(p.total).toBe(0);
    a.mouse = { x: p.mover!.x, y: p.mover!.y };
    updateTracking(p, a, 1500, 0, 1.5);
    updateTracking(p, a, 1516, 16, 1.516);
    expect(p.total).toBe(16);
  });
});

describe('peek', () => {
  it('records crosshair height when the enemy appears, then a headshot', () => {
    const a = arena(() => 0.1); // side 0 (left wall)
    const p = newPhase('peek', 0);
    a.mouse = { x: 400, y: 300 };
    updatePeek(p, a, 1200); // first peek is due at 1200
    expect([p.state, p.peeks]).toEqual(['show', 1]);
    const g = peekGeometry(p, a, 1200 + 200);
    expect(p.offs[0]).toBeCloseTo(300 - g.hy); // + = below the head (H is 600, so no scaling)
    a.mouse = { x: g.cx, y: g.hy };
    peekShot(p, a, 1200 + 200);
    expect([p.head, p.body, p.rts, p.state]).toEqual([1, 0, [200], 'wait']);
  });
});
