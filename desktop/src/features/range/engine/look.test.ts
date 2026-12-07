import { Look } from '@/features/range/engine/look';

describe('look', () => {
  it('turns 0.07 degrees per count times sensitivity and clamps pitch', () => {
    const l = new Look(0.5);
    l.move(1000, 0);
    expect(l.yaw).toBeCloseTo(35);
    l.move(0, -100000);
    expect(l.pitch).toBe(89);
  });

  it('zoomed in, scales by the ADS or scoped multiplier over the zoom', () => {
    const l = new Look(1);
    l.zoomSens = { ads: 1, scoped: 0.8 };
    l.zoomed(1.25, false);
    l.move(100, 0);
    expect(l.yaw).toBeCloseTo(7 / 1.25);
    l.zoomed(3.5, true);
    l.move(100, 0);
    expect(l.yaw).toBeCloseTo(7 / 1.25 + (7 * 0.8) / 3.5);
    l.zoomed(1, false);
    expect(l.zoomScale).toBe(1);
  });
});
