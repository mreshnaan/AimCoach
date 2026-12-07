// openvaim's player movement ("game" movement, its default), one fixed tick at a time: ground acceleration and
// friction per state (walk, run, crouch), air control with counter-steer, jumps, and the slow after a landing.
// Speeds scale with the gun (heavier guns run slower) and with aiming down sights.
import { at, type Keys } from '@/features/range/engine/recoil/keys';

interface StateTuning { accel: number; friction: number; frictionMin: number; braking: number; maxSpeed: number }

/** The movement table from the weapon pack. */
export interface Movement {
  base: StateTuning;
  /** By state: walk, run, air, crouch, rope, ... */
  state: StateTuning[];
  aboveMaxDecay: number;
  crouchSeconds: number;
  jump: {
    launch: number; gravity: number; crouchHop: number; speedLimit: number; angleThresholdDeg: number; counterSteerMult: number;
    counterSteerStartDeg: number; airControl: number; airBoostMult: number; airBoostThreshold: number; minFallForSlow: number;
    landSlow: { duration: number; intensity: Keys; curve: Keys };
  };
}

/** Movement states (also the index into the recoil and inaccuracy tables). */
export const WALK = 0;
export const RUN = 1;
export const AIR = 2;
export const CROUCH = 3;

/** Wish direction from the keys: x, z unit vector (or zero), and the raw key axes. */
export interface Wish { dx: number; dz: number; on: boolean; right: number; forward: number }

const R2D = 180 / Math.PI;

/** Top speed in a state, for a gun speed multiplier `m`. */
export function topSpeed(k: Movement, state: number, m: number): number {
  const s = k.state[state];
  const f = k.base.friction * s.friction;
  const cap = f > 0 ? (k.base.accel * s.accel) / f : Infinity;
  return m * Math.min(k.base.maxSpeed * s.maxSpeed, cap);
}

/** Ground movement for one tick: friction, then acceleration toward the wish, then the over-speed cap. */
export function ground(k: Movement, v: { x: number; z: number }, w: Wish, state: number, m: number, crouch: number, dt: number): void {
  const s = k.state[state];
  let accel = s.accel;
  // easing into a crouch blends toward crouch acceleration
  if (state <= RUN && crouch > 0) accel -= (accel - k.state[CROUCH].accel) * crouch;
  const push = k.base.accel * accel * m;
  const speed = Math.hypot(v.x, v.z);
  const drop = Math.max(k.base.friction * s.friction * speed, k.base.frictionMin * s.frictionMin * m) + (w.on ? 0 : k.base.braking * s.braking * m);
  const kept = Math.max(0, speed - drop * dt);
  let x = speed * speed >= 1e-12 ? (v.x / speed) * kept : 0;
  let z = speed * speed >= 1e-12 ? (v.z / speed) * kept : 0;
  if (w.on) {
    x += w.dx * push * dt;
    z += w.dz * push * dt;
  }
  capSpeed(k, x, z, topSpeed(k, state, m), dt, v);
}

/** Air control for one tick: limited, weaker when turning hard against the current speed. */
export function air(k: Movement, v: { x: number; z: number }, w: Wish, m: number, dt: number): void {
  const j = k.jump;
  const push = k.base.accel * k.state[AIR].accel * m;
  let x = v.x;
  let z = v.z;
  const speed = Math.hypot(x, z);
  if (w.on) {
    let control = j.airControl;
    if (speed < j.airBoostThreshold) control = Math.min(1, j.airBoostMult * control);
    let add = Math.min(push, push * control) * dt;
    let dx = w.dx;
    let dz = w.dz;
    const ux = speed * speed >= 1e-12 ? x / speed : 0;
    const uz = speed * speed >= 1e-12 ? z / speed : 0;
    const cos = Math.max(-1, Math.min(1, dx * ux + dz * uz));
    const angle = Math.acos(cos) * R2D;
    if (angle >= j.counterSteerStartDeg) add *= j.counterSteerMult;
    // diagonal strafing past the speed limit loses the part along the current direction
    if (Math.abs(w.forward) > 0.15 && Math.abs(w.right) > 0.15 && speed > j.speedLimit && angle > j.angleThresholdDeg && angle < 90) {
      dx -= ux * cos;
      dz -= uz * cos;
      const n = Math.hypot(dx, dz);
      if (n * n > 1e-8) {
        dx /= n;
        dz /= n;
      }
    }
    const along = x * dx + z * dz;
    if (along + add > j.speedLimit) add = Math.max(j.speedLimit - along, 0);
    x += dx * add;
    z += dz * add;
  }
  capSpeed(k, x, z, topSpeed(k, AIR, m), dt, v);
}

/** Above the state's top speed, speed decays toward it. */
function capSpeed(k: Movement, x: number, z: number, top: number, dt: number, out: { x: number; z: number }): void {
  const speed = Math.hypot(x, z);
  const over = speed - top;
  if (over > 0) {
    const s = Math.max(0, speed - Math.min(k.aboveMaxDecay * dt, over));
    x *= s / speed;
    z *= s / speed;
  }
  out.x = x;
  out.z = z;
}

/** Jump speed, a little less from a crouch. */
export const launchSpeed = (k: Movement, crouch: number) => k.jump.launch * (1 + (k.jump.crouchHop - 1) * crouch);

/** How hard a landing slows you (0 none), from the fall height and how high the jump rose. */
export function landingSlow(k: Movement, fall: number, rise: number): number {
  if (!(fall > k.jump.minFallForSlow)) return 0;
  const share = rise > 0 ? Math.max(0, Math.min(1, Math.max(fall, 0) / rise)) : 1;
  return share * at(k.jump.landSlow.intensity, fall);
}

/** Speed multiplier `since` seconds after a landing of strength `strength`. */
export function landingFactor(k: Movement, since: number, strength: number): number {
  const d = k.jump.landSlow.duration;
  if (since < 0 || since >= d) return 1;
  return 1 + (at(k.jump.landSlow.curve, Math.max(0, Math.min(1, since / d))) - 1) * strength;
}
