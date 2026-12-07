import { flat, lines } from '@/features/range/engine/curve';
import { RATE } from '@/features/range/engine/tick';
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

/** Holds the trigger for `seconds` of 128 Hz ticks; returns the shot ticks. */
function hold(w: Weapon, seconds: number, from = 0, auto = true): number[] {
  const ticks: number[] = [];
  for (let t = from; t < from + seconds * RATE; t++) {
    w.update(t);
    if ((auto || w.bursting) && w.fire(t)) ticks.push(t);
  }
  return ticks;
}

describe('weapon', () => {
  it('keeps to the magazine and reloads', () => {
    const w = new Weapon({ stability: gun() }, () => 0.5);
    expect(hold(w, 2)).toHaveLength(5);
    expect(w.fire(2 * RATE)).toBeNull();
    w.reload(2 * RATE);
    w.update(4 * RATE);
    expect(w.ammo).toBe(5);
  });

  it('holds the real fire rate on the shot clock even though shots do not land on ticks', () => {
    const w = new Weapon({ stability: gun({ firingRatePerSecond: 9.75, magazineSize: 100 }) }, () => 0.5);
    const shots = hold(w, 4);
    // 102.6 ms gaps: 13 or 14 ticks, averaging out to the rate
    expect(shots.length).toBe(Math.ceil(4 * 9.75));
    const gaps = new Set(shots.slice(1).map((t, i) => t - shots[i]));
    expect([...gaps].sort()).toEqual([13, 14]);
  });

  it('curve recoil climbs with the pitch curve and recovers when you stop', () => {
    const w = new Weapon({ stability: gun() }, () => 0.5);
    hold(w, 0.35);
    expect(w.kick().pitch).toBeCloseTo(4 * 0.55, 1);
    for (let t = 0.35 * RATE; t < 2 * RATE; t++) w.update(t);
    expect(w.kick().pitch).toBe(0);
  });

  it('adds the movement error to the cone', () => {
    const w = new Weapon({ stability: gun() }, () => 1);
    const p = w.fire(0, 3)!.pellets[0];
    expect(Math.hypot(p.pitch, p.yaw)).toBeCloseTo(3);
  });

  it('alt-fire: a slug on the crosshair, then five pellets in a 2 degree cone (plus movement error)', () => {
    const w = new Weapon({ stability: gun() }, () => 1);
    const shot = w.fire(0, 1, true)!;
    expect(shot.alt).toBe(true);
    expect(shot.pellets).toHaveLength(6);
    expect(Math.hypot(shot.pellets[0].pitch, shot.pellets[0].yaw)).toBeCloseTo(1);
    for (const p of shot.pellets.slice(1)) expect(Math.hypot(p.pitch, p.yaw)).toBeCloseTo(3);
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
    // one click: three shots 6 ticks apart (128 / 20, rounded), then nothing until the pause is over
    w.update(0);
    w.fire(0);
    const rest = hold(w, 0.25, 1, false);
    expect(rest).toEqual([6, 12]);
    expect(w.bursting).toBe(false);
    // the next burst may start round(128 * (1/20 + 0.3)) = 45 ticks after the last shot
    expect(w.ready(12 + 44)).toBe(false);
    expect(w.ready(12 + 45)).toBe(true);
  });

  it('snipers unscope after a shot and stay locked out for a moment', () => {
    const w = new Weapon({ stability: gun({ ads: { ...ADS, unscopeAfterShot: true, zoomLockAfterShotSeconds: 1 } }) }, () => 0.5);
    w.zoom = 1;
    w.fire(0);
    expect(w.zoom).toBe(0);
    expect(w.zoomLocked(RATE / 2)).toBe(true);
    expect(w.zoomLocked(RATE)).toBe(false);
  });
});
