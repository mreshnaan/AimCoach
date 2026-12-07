import { Look } from '@/features/range/engine/look';

describe('look', () => {
  it('turns 0.07 degrees per count times sensitivity and clamps pitch', () => {
    const l = new Look(0.5);
    l.move(1000, 0);
    expect(l.yaw).toBeCloseTo(35);
    l.move(0, -100000);
    expect(l.pitch).toBe(89);
  });
});
