// A made-up gun table in the game's format (no real gun data in the repo).
import { advance, aimNow, cameraNow, createSpray, shoot, type GameGun } from '@/features/range/engine/recoil/game';
import { at, glide, glideTo, now, spend, type Keys } from '@/features/range/engine/recoil/keys';
import { offset, spacedRolls } from '@/features/range/engine/recoil/spread';

const line = (pts: [number, number][]): Keys => pts.map(([t, v]) => [t, v, 'Linear', 0, 0]);
const seven = (v: number) => [v, v, v, v, v, v, v];
const channel = (curve: Keys) => ({ curve, state: seven(1), adsMult: seven(1), adsAdd: seven(0) });

const GUN: GameGun = {
  rate: 10, adsRate: null,
  error: channel(line([[0, 0.2], [10, 2]])),
  pitch: channel(line([[0, 0], [10, 10]])),
  yaw: channel(line([[0, 0], [10, 4]])),
  pitchDecay: { curve: line([[0, 2]]), add: 1, inc: 12 },
  yawDecay: { curve: line([[0, 2]]), add: 1, inc: 12 },
  errorPowers: seven(0.75),
  incInterp: 'Linear', recInterp: 'Linear', recoveryEnabled: true, recovery: line([[0, 0.1], [10, 0.5]]),
  yawDir: { baseChance: 0.1, mult: seven(1), timeToSwitch: 0.5, protected: 3, increaseInterp: 'Linear', recoveryInterp: 'Linear', overInterp: 'Linear' },
  gunRecovery: 0.4, tapEff: 2, tapDeduct: 0,
  cam: { followPitch: 0.5, followYaw: 0.5, popPitch: line([[0, 0], [0.1, 1], [1, 0]]), popYaw: line([[0, 0], [1, 0]]), pitchMinPop: 0, pitchMaxPop: 1, yawMinPop: 0, yawMaxPop: 1 },
};

/** Fires `n` shots 0.1 s apart (60 fps steps between them). */
function spray(n: number, rand = () => 0.99) {
  const st = createSpray(GUN, 0, false);
  for (let i = 0; i < n; i++) {
    shoot(st, GUN, 0, 0.1, rand);
    for (let k = 0; k < 6; k++) advance(st, GUN, 0.1 / 6, 0, false);
  }
  return st;
}

describe('game recoil curves', () => {
  it('reads linear, cubic and constant keys, clamped at the ends', () => {
    expect(at(line([[0, 0], [2, 4]]), 1)).toBeCloseTo(2);
    expect(at(line([[0, 0], [2, 4]]), 9)).toBe(4);
    expect(at([[0, 1, 'Constant', 0, 0], [1, 5, 'Linear', 0, 0]], 0.5)).toBe(1);
    expect(at([[0, 0, 'Cubic', 0, 0], [1, 1, 'Cubic', 0, 0]], 0.5)).toBeCloseTo(0.5);
    expect(at([], 3, 7)).toBe(7);
  });

  it('glides to a target over time', () => {
    const g = glide(0);
    glideTo(g, 10, 1, 0);
    spend(g, 0.25);
    expect(now(g)).toBeCloseTo(2.5);
    glideTo(g, 0, 1, 2);
    spend(g, 1);
    expect(now(g)).toBe(0);
  });
});

describe('game recoil model', () => {
  it('climbs one bullet per shot along the pitch curve', () => {
    const st = spray(5);
    const a = aimNow(st, GUN, 0, false);
    expect(a.progress).toBeCloseTo(5, 0);
    // decay multipliers drop while firing fast, so the climb is under the raw curve
    expect(a.pitch).toBeGreaterThan(0);
    expect(a.pitch).toBeLessThanOrEqual(5 + 1e-9);
    expect(a.err).toBeGreaterThan(0.2);
  });

  it('recovers to rest after you stop', () => {
    const st = spray(6);
    for (let i = 0; i < 120; i++) advance(st, GUN, 1 / 60, 0, false);
    const a = aimNow(st, GUN, 0, false);
    expect(a.progress).toBeCloseTo(0);
    expect(a.pitch).toBeCloseTo(0);
  });

  it('flips sideways once past the protected bullets when the chance comes up', () => {
    const right = aimNow(spray(8), GUN, 0, false).yaw;
    // a low roll always beats the built-up chance: the spray swings to the other side
    let k = 0;
    const flips = aimNow(spray(8, () => (k++ > 4 ? 0 : 0.99)), GUN, 0, false).yaw;
    expect(right).toBeGreaterThan(0);
    expect(flips).toBeLessThan(right);
  });

  it('the view follows part of the recoil, plus a pop on each shot', () => {
    const st = spray(4);
    const a = aimNow(st, GUN, 0, false);
    const c = cameraNow(st, GUN, 0, false);
    expect(c.pitch).toBeGreaterThanOrEqual(a.pitch * 0.5 - 1e-9);
    expect(c.pitch).toBeLessThan(a.pitch + 1);
  });
});

describe('spread', () => {
  it('stays inside the cone; power below 1 pushes bullets out', () => {
    expect(Math.hypot(offset({ angle: 0.3, radius: 1 }, 2, 0.75).pitch, offset({ angle: 0.3, radius: 1 }, 2, 0.75).yaw)).toBeCloseTo(2);
    const r = offset({ angle: 0, radius: 0.25 }, 1, 0.5);
    expect(r.yaw).toBeCloseTo(0.5);
  });

  it('spaces shotgun pellets apart', () => {
    let s = 3;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const minGap = (rolls: { angle: number; radius: number }[]) => {
      const pts = rolls.map((r) => offset(r, 5, 0.75));
      let best = Infinity;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) best = Math.min(best, Math.hypot(pts[i].pitch - pts[j].pitch, pts[i].yaw - pts[j].yaw));
      return best;
    };
    const plain = minGap(spacedRolls(12, 0, 0.75, rand));
    const spaced = minGap(spacedRolls(12, 8, 0.75, rand));
    expect(spaced).toBeGreaterThan(plain);
  });
});
