import { lines, flat } from '@/features/range/engine/curve';
import { Weapon, type Stability } from '@/features/range/engine/weapon';

const gun = (over: Partial<Stability> = {}): Stability => ({
  firingRatePerSecond: 10, magazineSize: 5, reloadSeconds: 2,
  errorCurve: flat(0), recoveryCurve: flat(0.5),
  pitchCurve: lines([[0, 0], [10, 10]]), yawCurve: flat(0),
  yawSwitch: { protectedBulletCount: 99, timeToSwitchSeconds: 1, baseSwitchChance: 0 },
  ads: null, pelletsPerShot: 1, ...over,
});

describe('weapon', () => {
  it('keeps to the fire rate and the magazine', () => {
    const w = new Weapon(gun(), () => 0.5);
    expect(w.fire(0)).not.toBeNull();
    expect(w.fire(0.05)).toBeNull();
    let shots = 1;
    for (let t = 0.1; t < 2; t += 0.1) if (w.fire(t)) shots++;
    expect(shots).toBe(5);
    w.reload(2);
    expect(w.fire(3)).toBeNull();
    w.update(4.1);
    expect(w.ammo).toBe(5);
  });

  it('climbs with the pitch curve and recovers when you stop', () => {
    const w = new Weapon(gun(), () => 0.5);
    for (let i = 0; i < 4; i++) w.fire(i * 0.1);
    expect(w.kick(0.3).pitch).toBeCloseTo(4 * 0.55);
    expect(w.kick(0.4 + 0.25).pitch).toBeCloseTo(2 * 0.55);
    expect(w.kick(2).pitch).toBe(0);
  });

  it('spreads pellets inside the error cone', () => {
    const w = new Weapon(gun({ errorCurve: flat(2), pelletsPerShot: 12 }));
    const shot = w.fire(0)!;
    expect(shot.pellets).toHaveLength(12);
    for (const p of shot.pellets) expect(Math.hypot(p.pitch, p.yaw)).toBeLessThanOrEqual(2 + 1e-9);
  });
});
