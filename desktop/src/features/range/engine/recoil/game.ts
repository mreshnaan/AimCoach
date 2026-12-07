// The game recoil model, as openvaim runs it ("game3"): each gun's table drives a spray state that eases between
// targets. Per shot, progress rises (taps can bank extra), error/pitch/yaw follow their curves, the sideways
// direction can flip by a chance that builds up past the protected bullets, and pitch/yaw are scaled by decay
// multipliers that build back up over time. When you stop, progress eases back to 0 over the recovery curve.
// `move` is the movement state index (0 standing still); `ads` uses the table's aim-down-sights multipliers.
import { at, done, ease, glide, glideTo, jumpTo, now, spend, type Glide, type Keys } from '@/features/range/engine/recoil/keys';

interface Channel { curve: Keys; state: number[]; adsMult: number[]; adsAdd: number[] }
interface DecaySpec { curve: Keys; add: number; inc: number }

/** One gun's recoil table (from the weapon pack, unchanged). */
export interface GameGun {
  rate: number;
  adsRate: number | null;
  error: Channel;
  pitch: Channel;
  yaw: Channel;
  pitchDecay: DecaySpec;
  yawDecay: DecaySpec;
  errorPowers: number[];
  incInterp: string;
  recInterp: string;
  recoveryEnabled: boolean;
  recovery: Keys;
  yawDir: { baseChance: number; mult: number[]; timeToSwitch: number; protected: number; increaseInterp: string; recoveryInterp: string; overInterp: string };
  gunRecovery: number;
  tapEff: number;
  tapDeduct: number;
  cam: { followPitch: number; followYaw: number; popPitch: Keys; popYaw: Keys; pitchMinPop: number; pitchMaxPop: number; yawMinPop: number; yawMaxPop: number };
}

interface Decay { cur: number; dsv: number; dst: number }

export interface SprayState {
  /** progress, error, pitch, yaw, chance to flip sideways. */
  iv: [Glide, Glide, Glide, Glide, Glide];
  /** Sideways direction, ±1 (eases when it flips). */
  side: Glide;
  bank: number;
  gunRecoveryLeft: number;
  /** Seconds since the gun was drawn. */
  clock: number;
  pitchDecay: Decay;
  yawDecay: Decay;
}

/** Where the next bullet goes now, degrees (up and right positive), and its spread. */
export interface Aim { pitch: number; yaw: number; err: number; power: number; progress: number }

const sample = (g: GameGun, s: number) => ({ err: at(g.error.curve, s), pitch: at(g.pitch.curve, s), yaw: at(g.yaw.curve, s) });

/** The decay multipliers' ceilings for this movement state. */
function decayCap(g: GameGun, move: number, ads: boolean) {
  const c = (ch: Channel) => ch.state[move] * (ads ? ch.adsMult[move] : 1) + (ads ? ch.adsAdd[move] : 0);
  return { pitch: c(g.pitch), yaw: c(g.yaw) };
}

export function createSpray(g: GameGun, move: number, ads: boolean): SprayState {
  const s0 = sample(g, 0);
  const cap = decayCap(g, move, ads);
  return {
    iv: [glide(0), glide(s0.err), glide(s0.pitch), glide(s0.yaw), glide(0)], side: glide(1), bank: 0, gunRecoveryLeft: 0, clock: 0,
    pitchDecay: { cur: cap.pitch, dsv: cap.pitch, dst: 0 }, yawDecay: { cur: cap.yaw, dsv: cap.yaw, dst: 0 },
  };
}

/** Moves a decay multiplier toward `cap`: it drops while firing fast and climbs back by `inc` per second. */
function decayStep(st: SprayState, d: Decay, spec: DecaySpec, cap: number): void {
  const t = st.clock;
  const s = now(st.iv[0]);
  if (t < d.dst) d.dst = t;
  if (cap < d.dsv) {
    const rate = at(spec.curve, s) * d.cur + spec.add;
    const k = d.dsv > 0 ? (Math.max(0, t - d.dst) * rate) / d.dsv : 1;
    const v = k >= 1 ? 0 : k > 0 ? d.dsv - k * d.dsv : d.dsv;
    if (v > cap) {
      d.cur = d.dsv = v;
      d.dst = t;
      return;
    }
  }
  d.cur = d.dsv = Math.min(d.cur + Math.max(0, t - d.dst) * spec.inc, cap);
  d.dst = t;
}

/** Eases progress (and error, pitch, yaw with it) to `target` over `dur` seconds. */
function aimFor(st: SprayState, g: GameGun, target: number, dur: number): void {
  let kind: number;
  if (target > now(st.iv[0])) {
    kind = ease(g.incInterp);
    target += st.bank;
  } else kind = ease(g.recInterp);
  const v = sample(g, target);
  glideTo(st.iv[0], target, dur, kind);
  glideTo(st.iv[1], v.err, dur, kind);
  glideTo(st.iv[2], v.pitch, dur, kind);
  glideTo(st.iv[3], v.yaw, dur, kind);
}

const spendAll = (st: SprayState, dt: number) => {
  for (let i = 1; i <= 4; i++) spend(st.iv[i], dt);
};

/** Time passes: glides move on, recovery starts once a shot's climb is done, decay multipliers update. */
export function advance(st: SprayState, g: GameGun, dt: number, move: number, ads: boolean): void {
  st.clock += dt;
  const p = st.iv[0];
  const used = Math.min(p.left, dt);
  p.left -= used;
  spendAll(st, used);
  let flipped = false;
  if (p.left <= 0 && g.recoveryEnabled) {
    if (p.to !== 0) {
      const dur = at(g.recovery, now(p));
      aimFor(st, g, 0, dur);
      glideTo(st.iv[4], 0, dur, ease(g.yawDir.recoveryInterp));
      const rest = dt - used;
      if (rest > 0) {
        const r = Math.min(p.left, rest);
        p.left -= r;
        spendAll(st, r);
      }
    } else if (used > 0) {
      jumpTo(st.side, 1, ease(g.yawDir.overInterp));
      flipped = true;
    }
  }
  if (!flipped) spend(st.side, dt);
  if (st.gunRecoveryLeft > 0) {
    st.gunRecoveryLeft = Math.max(0, st.gunRecoveryLeft - dt);
    if (st.gunRecoveryLeft === 0) st.bank = 0;
  }
  const cap = decayCap(g, move, ads);
  decayStep(st, st.pitchDecay, g.pitchDecay, cap.pitch);
  decayStep(st, st.yawDecay, g.yawDecay, cap.yaw);
}

/** Where the next bullet goes and how wide it spreads, right now. */
export function aimNow(st: SprayState, g: GameGun, move: number, ads: boolean): Aim {
  const err = (ads ? g.error.adsMult[move] : 1) * now(st.iv[1]) + (ads ? g.error.adsAdd[move] : 0);
  return {
    progress: now(st.iv[0]),
    err: Math.max(0, err * g.error.state[move]),
    power: g.errorPowers[move],
    pitch: now(st.iv[2]) * st.pitchDecay.cur,
    yaw: now(st.iv[3]) * now(st.side) * st.yawDecay.cur,
  };
}

/** How the view moves: part of the recoil plus a short pop on each shot. */
export function cameraNow(st: SprayState, g: GameGun, move: number, ads: boolean): { pitch: number; yaw: number } {
  const c = g.cam;
  const a = aimNow(st, g, move, ads);
  let pitch = 0;
  let yaw = 0;
  const p = st.iv[0];
  if (p.to !== 0) {
    const k = done(p);
    const tp = st.iv[2].to * st.pitchDecay.cur;
    const ty = st.iv[3].to * now(st.side) * st.yawDecay.cur;
    pitch = Math.sign(tp || 1) * Math.max(Math.min(Math.abs(tp), c.pitchMaxPop), c.pitchMinPop) * at(c.popPitch, k);
    yaw = Math.sign(ty || 1) * Math.max(Math.min(Math.abs(ty), c.yawMaxPop), c.yawMinPop) * at(c.popYaw, k);
  }
  return { pitch: a.pitch * c.followPitch + pitch, yaw: a.yaw * c.followYaw + yaw };
}

/** A shot: banks taps, maybe flips sideways, and starts the climb to the next bullet over `interval` seconds. */
export function shoot(st: SprayState, g: GameGun, move: number, interval: number, rand: () => number): void {
  const p = st.iv[0];
  if (st.gunRecoveryLeft > 0) {
    let banked = false;
    if (p.to === 0) {
      const k = done(p);
      if (k !== 0) {
        st.gunRecoveryLeft = g.gunRecovery;
        st.bank += (k * k) / g.tapEff;
        banked = true;
      }
    }
    if (!banked) {
      st.bank = Math.max(0, st.bank - g.tapDeduct);
      st.gunRecoveryLeft = g.gunRecovery;
    }
  } else st.gunRecoveryLeft = g.gunRecovery;
  const s = now(p);
  if (!(st.side.left > 0)) {
    const chance = st.iv[4];
    if (rand() > now(chance)) {
      const add = s >= g.yawDir.protected ? g.yawDir.baseChance : 0;
      glideTo(chance, now(chance) + add * g.yawDir.mult[move], interval, ease(g.yawDir.increaseInterp));
    } else {
      glideTo(st.side, -st.side.to, g.yawDir.timeToSwitch, ease(g.yawDir.overInterp));
      jumpTo(chance, 0, ease(g.yawDir.recoveryInterp));
    }
  }
  aimFor(st, g, s + 1, interval);
}
