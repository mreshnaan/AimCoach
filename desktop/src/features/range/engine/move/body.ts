// The player in the range: WASD movement with the pack's physics, the eye height (standing or crouched), and the
// movement error and state that feed the gun. Without a pack there is no movement table, so you stand still.
import * as THREE from 'three';

import { Inaccuracy } from '@/features/range/engine/move/inaccuracy';
import { NO_KEYS, Player, type Bounds, type MoveKeys } from '@/features/range/engine/move/player';
import type { Movement } from '@/features/range/engine/move/physics';
import { EYE_HEIGHT } from '@/features/range/engine/scene';
import { TICK } from '@/features/range/engine/tick';
import type { Weapon } from '@/features/range/engine/weapon';
import type { Gun, Rules } from '@/features/range/engine/weapons';

/** Key codes to movement keys. */
const AXES: Record<string, ['forward' | 'right', number]> = { KeyW: ['forward', 1], KeyS: ['forward', -1], KeyD: ['right', 1], KeyA: ['right', -1] };
const FLAGS: Record<string, 'walk' | 'crouch' | 'jump'> = { ShiftLeft: 'walk', ShiftRight: 'walk', ControlLeft: 'crouch', ControlRight: 'crouch', KeyC: 'crouch', Space: 'jump' };

export class Body {
  readonly keys: MoveKeys = { ...NO_KEYS };
  private readonly held = new Set<string>();
  private readonly player: Player | null;
  private readonly eyes: { stand: number; crouch: number };
  private inaccuracy: Inaccuracy | null = null;
  private gun: Gun | null = null;

  constructor(private readonly k: Movement | null, eye: Rules['eye'], bounds: Bounds) {
    this.player = k ? new Player(k, bounds) : null;
    this.eyes = eye ?? { stand: EYE_HEIGHT, crouch: EYE_HEIGHT };
  }

  setGun(gun: Gun): void {
    this.gun = gun;
    this.inaccuracy = this.k ? new Inaccuracy(this.k, gun.moveError, this.gunSpeed) : null;
  }

  /** The gun's share of top speed (heavier guns run slower). */
  private get gunSpeed(): number {
    return this.k && this.gun ? this.gun.runSpeed / this.k.base.maxSpeed : 1;
  }

  /** Back to the start, standing still, no keys. */
  reset(): void {
    this.player?.reset();
    this.release();
    if (this.gun) this.setGun(this.gun);
  }

  /** A movement key went down or up; returns whether it is one. */
  key(code: string, down: boolean): boolean {
    const axis = AXES[code];
    const flag = FLAGS[code];
    if (!axis && !flag) return false;
    if (down) this.held.add(code);
    else this.held.delete(code);
    this.keys.forward = (this.held.has('KeyW') ? 1 : 0) - (this.held.has('KeyS') ? 1 : 0);
    this.keys.right = (this.held.has('KeyD') ? 1 : 0) - (this.held.has('KeyA') ? 1 : 0);
    for (const f of ['walk', 'crouch', 'jump'] as const) this.keys[f] = Object.entries(FLAGS).some(([c, v]) => v === f && this.held.has(c));
    return true;
  }

  /** Lets go of every key (pause, focus lost). */
  release(): void {
    this.held.clear();
    Object.assign(this.keys, NO_KEYS);
  }

  /** One tick: move, then update the movement error and tell the gun the movement state. */
  tick(tick: number, yaw: number, ads: boolean, scoped: boolean, weapon: Weapon, solid: readonly THREE.Object3D[]): void {
    const p = this.player;
    const inacc = this.inaccuracy;
    if (!p || !inacc) return;
    const now = tick * TICK;
    const zoomRatio = ads ? this.gun?.stability.ads?.movementRatio ?? 1 : 1;
    p.step(this.keys, yaw, this.gunSpeed, zoomRatio, solid, now, TICK);
    const s = weapon.stability();
    inacc.update(p.input(this.keys), now + TICK, s.hip, s.zoomed, scoped);
    weapon.move = inacc.state;
  }

  /** Extra spread from moving, degrees. */
  get error(): number {
    return this.inaccuracy?.deg ?? 0;
  }

  /** Speed, metres per second (for the HUD). */
  get speed(): number {
    return this.player?.speed ?? 0;
  }

  /** Puts the eye where the player's head is. */
  eye(out: THREE.Vector3): void {
    const p = this.player;
    if (!p) {
      out.set(0, EYE_HEIGHT, 0);
      return;
    }
    const e = this.eyes;
    out.set(p.pos.x, p.pos.y + e.stand + (e.crouch - e.stand) * p.crouch, p.pos.z);
  }
}
