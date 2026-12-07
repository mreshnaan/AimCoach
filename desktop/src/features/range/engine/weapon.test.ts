import { flat, lines } from '@/features/range/engine/curve';
import { Weapon, type Ads, type Stability } from '@/features/range/engine/weapon';

const gun = (over: Partial<Stability> = {}): Stability => ({
  firingRatePerSecond: 10, magazineSize: 5, reloadSeconds: 2,
  errorCurve: flat(0), recoveryCurve: flat(0.5),
  pitchCurve: lines([[0, 0], [10, 10]]), yawCurve: flat(0),
  yawSwitch: { protectedBulletCount: 99, timeToSwitchSeconds: 1, baseSwitchChance: 0 },
  ads: null, pelletsPerShot: 1, ...over,
});

const ADS: Ads = {
  levels: [{ zoomMultiplier: 1.25, fov1PDegrees: 60 }], pitchRecoilMultiplier: 1, yawRecoilMultiplier: 1, errorMultiplier: 1, errorAddendDegrees: 0,
  fireRateMultiplier: 1, errorCurveOverride: null, pitchCurveOverride: null, yawCurveOverride: null, recoveryCurveOverride: null,
  transitionSeconds: 0.1, unscopeAfterShot: false, cameraFollowPercent: 0.8,
};

/** Holds the trigger for `seconds` at 60 fps; returns the shot times. */
function hold(w: Weapon, seconds: number, from = 0, auto = true): number[] {
  const times: number[] = [];
  for (let t = from; t < from + seconds; t += 1 / 60) {
    w.update(t, 1 / 60);
    if (auto || w.bursting) while (w.ready(t) && w.fire(t)) times.push(t);
  }
  return times;
}

describe('weapon', () => {
  it('keeps to the magazine and reloads', () => {
    const w = new Weapon({ stability: gun() }, () => 0.5);
    expect(hold(w, 2)).toHaveLength(5);
    expect(w.fire(2)).toBeNull();
    w.reload(2);
    w.update(4.1, 0);
    expect(w.ammo).toBe(5);
  });

  it('holds the real fire rate even when frames and shots do not line up', () => {
    const w = new Weapon({ stability: gun({ firingRatePerSecond: 9.75, magazineSize: 100 }) }, () => 0.5);
    // 60 fps would round 102.6 ms gaps up to 116.7 ms without the steady cadence
    expect(hold(w, 2).length).toBeGreaterThanOrEqual(19);
  });

  it('curve recoil climbs with the pitch curve and recovers when you stop', () => {
    const w = new Weapon({ stability: gun() }, () => 0.5);
    hold(w, 0.35);
    expect(w.kick().pitch).toBeCloseTo(4 * 0.55, 1);
    for (let t = 0.35; t < 2; t += 1 / 60) w.update(t, 1 / 60);
    expect(w.kick().pitch).toBe(0);
  });

  it('spreads pellets inside the error cone', () => {
    const w = new Weapon({ stability: gun({ errorCurve: flat(2), pelletsPerShot: 12, pelletErrorRetries: 3 }) });
    const shot = w.fire(0)!;
    expect(shot.pellets).toHaveLength(12);
    for (const p of shot.pellets) expect(Math.hypot(p.pitch, p.yaw)).toBeLessThanOrEqual(2 + 1e-9);
  });

  it('fires bursts while aiming down sights', () => {
    const burst = { shotsPerEntry: 3, internalRatePerSecond: 20, recoverySeconds: 0.3 };
    const w = new Weapon({ stability: gun({ magazineSize: 30, ads: { ...ADS, burst } }) }, () => 0.5);
    w.zoom = 1;
    // one click: three quick shots, then nothing until the pause is over
    w.update(0, 0);
    w.fire(0);
    const rest = hold(w, 0.25, 1 / 60, false);
    expect(rest).toHaveLength(2);
    expect(rest[1] - rest[0]).toBeCloseTo(0.05, 1);
    expect(w.bursting).toBe(false);
  });

  it('snipers unscope after a shot and stay locked out for a moment', () => {
    const w = new Weapon({ stability: gun({ ads: { ...ADS, unscopeAfterShot: true, zoomLockAfterShotSeconds: 1 } }) }, () => 0.5);
    w.zoom = 1;
    w.fire(0);
    expect(w.zoom).toBe(0);
    expect(w.zoomLocked(0.5)).toBe(true);
    expect(w.zoomLocked(1.1)).toBe(false);
  });
});
