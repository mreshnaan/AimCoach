// The player's body, one 128 Hz tick at a time, as openvaim's movement step does it: jump, gravity, ground or air
// movement toward the keys, landing slow, and the landing record the inaccuracy uses. Collision is simple: a
// box body against the floor, the room's bounds and the cover boxes (which you can stand on).
import * as THREE from 'three';

import type { MoveInput } from '@/features/range/engine/move/inaccuracy';
import { air, CROUCH, ground, landingFactor, landingSlow, launchSpeed, RUN, WALK, type Movement, type Wish } from '@/features/range/engine/move/physics';

/** Keys held this tick. */
export interface MoveKeys { forward: number; right: number; walk: boolean; crouch: boolean; jump: boolean }
export const NO_KEYS: MoveKeys = { forward: 0, right: 0, walk: false, crouch: false, jump: false };

/** Where the player may go: x and z limits. */
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

const RADIUS = 0.42;
const HEIGHT = 1.96;
const EPS = 1e-4;

const box = new THREE.Box3();

export class Player {
  /** Feet position. */
  readonly pos = new THREE.Vector3();
  readonly vel = { x: 0, z: 0 };
  vy = 0;
  grounded = true;
  crouch = 0;
  private jumpY0 = 0;
  private jumpY1 = 0;
  private slowAt = -1;
  private slowBy = 0;
  private landAt = -1;
  private landSpeed = 0;
  private now = 0;

  constructor(private readonly k: Movement, private readonly bounds: Bounds) {}

  reset(x = 0, z = 0): void {
    this.pos.set(x, 0, z);
    this.vel.x = this.vel.z = this.vy = 0;
    this.grounded = true;
    this.crouch = 0;
    this.slowAt = this.landAt = -1;
  }

  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  /** What the inaccuracy needs this tick. */
  input(keys: MoveKeys): MoveInput {
    return { speed: this.speed, airborne: !this.grounded, crouchHeld: keys.crouch, crouchAmount: this.crouch, sinceLand: this.landAt >= 0 ? this.now - this.landAt : -1, landSpeed: this.landSpeed };
  }

  /**
   * One tick of `dt` seconds ending at `now`. `yaw`: look yaw in degrees (right positive, 0 = -Z);
   * `gunM`: the gun's speed share; `zoomRatio`: the aim-down-sights speed share; `solid`: cover.
   */
  step(keys: MoveKeys, yaw: number, gunM: number, zoomRatio: number, solid: readonly THREE.Object3D[], now: number, dt: number): void {
    const k = this.k;
    this.crouch += Math.max(-dt / Math.max(0.01, k.crouchSeconds), Math.min(dt / Math.max(0.01, k.crouchSeconds), (keys.crouch ? 1 : 0) - this.crouch));
    if (keys.jump && this.grounded) {
      this.grounded = false;
      this.vy = launchSpeed(k, this.crouch);
      this.jumpY0 = this.jumpY1 = this.pos.y;
      this.slowAt = -1;
    }
    const wasAir = !this.grounded;
    const vy0 = this.vy;
    if (wasAir) this.vy -= k.jump.gravity * dt;
    const rise = 0.5 * (vy0 + this.vy) * dt;
    const w = wish(keys, yaw);
    if (wasAir) air(k, this.vel, w, gunM, dt);
    else {
      const slow = this.slowAt >= 0 ? landingFactor(k, now - this.slowAt, this.slowBy) : 1;
      const state = keys.crouch ? CROUCH : keys.walk ? WALK : RUN;
      ground(k, this.vel, w, state, gunM * zoomRatio * slow, this.crouch, dt);
    }
    this.grounded = this.collide(solid, rise, dt);
    const at = now + dt;
    if (wasAir && this.grounded) {
      const y = this.pos.y;
      const peak = Math.max(this.jumpY1, y);
      const by = landingSlow(k, peak - y, peak - this.jumpY0);
      this.slowAt = by > 0 ? at : -1;
      this.slowBy = by;
      this.landAt = at;
      this.landSpeed = Math.hypot(this.vel.x, this.vel.z, this.vy);
    } else if (!wasAir && !this.grounded) {
      // walked off a ledge
      this.jumpY0 = this.jumpY1 = this.pos.y;
      this.slowAt = -1;
    } else if (!this.grounded) this.jumpY1 = Math.max(this.jumpY1, this.pos.y);
    if (this.grounded) this.vy = 0;
    if (this.slowAt >= 0 && at - this.slowAt >= k.jump.landSlow.duration) this.slowAt = -1;
    this.now = at;
  }

  /** Moves by the velocity, pushing out of cover; returns whether the feet are on something. */
  private collide(solid: readonly THREE.Object3D[], rise: number, dt: number): boolean {
    const p = this.pos;
    const b = this.bounds;
    p.x = Math.max(b.minX + RADIUS, Math.min(b.maxX - RADIUS, p.x + this.vel.x * dt));
    p.z = Math.max(b.minZ + RADIUS, Math.min(b.maxZ - RADIUS, p.z + this.vel.z * dt));
    const from = p.y;
    p.y += rise;
    let floor = 0;
    for (const o of solid) {
      box.setFromObject(o);
      if (p.x + RADIUS <= box.min.x || p.x - RADIUS >= box.max.x || p.z + RADIUS <= box.min.z || p.z - RADIUS >= box.max.z) continue;
      // feet were above its top: stand on it
      if (from >= box.max.y - EPS) {
        floor = Math.max(floor, box.max.y);
        continue;
      }
      if (p.y + HEIGHT <= box.min.y) continue;
      // push out along the shallower side
      const ox = Math.min(p.x + RADIUS - box.min.x, box.max.x - (p.x - RADIUS));
      const oz = Math.min(p.z + RADIUS - box.min.z, box.max.z - (p.z - RADIUS));
      if (ox < oz) {
        p.x = p.x < (box.min.x + box.max.x) / 2 ? box.min.x - RADIUS : box.max.x + RADIUS;
        this.vel.x = 0;
      } else {
        p.z = p.z < (box.min.z + box.max.z) / 2 ? box.min.z - RADIUS : box.max.z + RADIUS;
        this.vel.z = 0;
      }
    }
    if (p.y <= floor + EPS && this.vy <= 0) {
      p.y = floor;
      return true;
    }
    return false;
  }
}

/** Key axes to a world direction for our yaw (right positive, 0 = -Z). */
function wish(keys: MoveKeys, yaw: number): Wish {
  const n = Math.hypot(keys.right, keys.forward);
  const right = n > 0 ? keys.right / n : 0;
  const forward = n > 0 ? keys.forward / n : 0;
  const r = (yaw * Math.PI) / 180;
  const s = Math.sin(r);
  const c = Math.cos(r);
  return { dx: c * right + s * forward, dz: s * right - c * forward, on: n > 0, right, forward };
}
