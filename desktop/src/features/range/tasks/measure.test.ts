import * as THREE from 'three';

import { angles, Clicks, spot } from '@/features/range/tasks/measure';

describe('task measurements', () => {
  it('places points by angle and reads the angles back', () => {
    const eye = new THREE.Vector3(0, 1.6, 0);
    const p = spot(eye, 20, -5, 10);
    const a = angles(p.clone().sub(eye));
    expect(a.yaw).toBeCloseTo(20);
    expect(a.pitch).toBeCloseTo(-5);
  });

  it('counts overshoots past the target and undershoots short of it', () => {
    const c = new Clicks();
    const from = { yaw: 0, pitch: 0 };
    const to = { yaw: 10, pitch: 0 };
    c.miss(from, to, { yaw: 12, pitch: 0 });
    c.miss(from, to, { yaw: 7, pitch: 1 });
    c.hit(0.5);
    expect([c.over, c.under, c.hits, c.shots]).toEqual([1, 1, 1, 3]);
    expect(c.stats().t).toBe(500);
  });
});
