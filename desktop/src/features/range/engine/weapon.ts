// One gun's shooting on the 128 Hz tick, timed as openvaim does it: the fire rate runs on a shot clock (so the
// rhythm holds even though shots don't land on ticks), aim-down-sights bursts in whole ticks, magazine, reload,
// scope lock, and bullets spread inside the error cone (the gun's plus the movement error). Recoil comes from a
// RecoilModel.
import type { Curve } from '@/features/range/engine/curve';
import type { GameGun } from '@/features/range/engine/recoil/game';
import { CurveRecoil, GameRecoil, type Aim, type RecoilModel } from '@/features/range/engine/recoil/model';
import { offset, spacedRolls, type Roll } from '@/features/range/engine/recoil/spread';
import { RATE, TICK } from '@/features/range/engine/tick';

/** Aiming down sights fires bursts: this many shots at the inner rate, then a pause. */
export interface Burst { shotsPerEntry: number; internalRatePerSecond: number; recoverySeconds: number }

export interface Ads {
  levels: { zoomMultiplier: number; fov1PDegrees: number }[];
  pitchRecoilMultiplier: number;
  yawRecoilMultiplier: number;
  errorMultiplier: number;
  errorAddendDegrees: number;
  fireRateMultiplier: number;
  errorCurveOverride: Curve | null;
  pitchCurveOverride: Curve | null;
  yawCurveOverride: Curve | null;
  recoveryCurveOverride: Curve | null;
  transitionSeconds: number;
  unscopeAfterShot: boolean;
  /** Share of the recoil the view follows while aiming down sights (curve model). */
  cameraFollowPercent: number;
  burst?: Burst | null;
  /** Seconds after a scoped shot before you can scope in again. */
  zoomLockAfterShotSeconds?: number;
  /** Share of the run speed while aiming down sights. */
  movementRatio?: number;
}

export interface Stability {
  firingRatePerSecond: number;
  magazineSize: number;
  reloadSeconds: number;
  errorCurve: Curve;
  recoveryCurve: Curve;
  pitchCurve: Curve;
  yawCurve: Curve;
  yawSwitch: { protectedBulletCount: number; timeToSwitchSeconds: number; baseSwitchChance: number };
  ads: Ads | null;
  pelletsPerShot: number;
  /** Tries per pellet at spacing shotgun pellets apart. */
  pelletErrorRetries?: number;
}

/** Direction of one bullet, in degrees away from where the crosshair rests (up and right are positive). */
export interface Pellet { pitch: number; yaw: number }
export interface Shot {
  pellets: Pellet[];
  progress: number;
  /** Bucky alt-fire: pellet 0 is a slug; the rest burst from where it stops, offset from its direction. */
  alt?: boolean;
}

/** Bucky alt-fire: pellets after the slug, and their cone before movement error. */
const ALT_PELLETS = 5;
const ALT_CONE = 2;
/** Spread evenly over the disc. */
const EVEN = 0.5;

/** What a gun needs to shoot: its stats and, when the pack has them, its game recoil tables. */
export interface GunSpec { stability: Stability; recoil?: GameGun | null; scoped?: GameGun | null }

/** The game model when the gun has its table, else the curve model. */
export const recoilFor = (g: GunSpec, rand: () => number): RecoilModel =>
  g.recoil ? new GameRecoil(g.recoil, g.scoped ?? null, rand) : new CurveRecoil(g.stability, rand);

export class Weapon {
  readonly s: Stability;
  ammo: number;
  /** Scope level (0 = hip). */
  zoom = 0;
  private readonly recoil: RecoilModel;
  /** The shot clock: seconds when the next shot is due. */
  private due = -Infinity;
  /** Tick of the last shot (or, after a burst, when the next burst may start less one burst gap). */
  private lastTick = -Infinity;
  private burstLeft = 0;
  private reloadEnd = -1;
  private zoomLockUntil = -1;

  constructor(gun: GunSpec, private readonly rand: () => number = Math.random) {
    this.s = gun.stability;
    this.recoil = recoilFor(gun, rand);
    this.ammo = this.s.magazineSize;
  }

  private get ads(): boolean {
    return this.zoom > 0;
  }

  private get burst(): Burst | null {
    return this.ads ? this.s.ads?.burst ?? null : null;
  }

  /** Movement state for the recoil tables (walk/still, run, air, crouch). */
  set move(state: number) {
    this.recoil.move = state;
  }

  /** Spray progress at rest, hip and scoped: steadies the movement error. */
  stability(): { hip: number; zoomed: number } {
    return this.recoil.stability();
  }

  reloading(tick: number): boolean {
    return tick < this.reloadEnd;
  }

  reload(tick: number): void {
    if (this.reloading(tick) || this.ammo === this.s.magazineSize) return;
    this.reloadEnd = tick + Math.max(1, Math.ceil(this.s.reloadSeconds * RATE));
    this.zoom = 0;
    this.burstLeft = 0;
  }

  /** One tick passes: the recoil settles, a reload finishes. */
  update(tick: number): void {
    if (this.reloadEnd >= 0 && tick >= this.reloadEnd) {
      this.ammo = this.s.magazineSize;
      this.reloadEnd = -1;
    }
    this.recoil.advance(TICK, this.ads);
  }

  ready(tick: number): boolean {
    if (this.ammo <= 0 || this.reloading(tick)) return false;
    const b = this.burst;
    return b ? tick - this.lastTick >= gapTicks(b) : tick * TICK + 1e-9 >= this.due;
  }

  /** A burst is under way: its other shots fire on their own. */
  get bursting(): boolean {
    return this.burstLeft > 0;
  }

  /** Can't scope in yet after a scoped shot. */
  zoomLocked(tick: number): boolean {
    return tick < this.zoomLockUntil;
  }

  /** How far recoil pushes the view (and the crosshair) now, degrees. */
  camera(): Pellet {
    return this.recoil.camera(this.ads);
  }

  /** Where a bullet fired now would go (before spread), degrees from the crosshair's rest point. */
  kick(): Pellet {
    const a = this.recoil.aim(this.ads);
    return { pitch: a.pitch, yaw: a.yaw };
  }

  /**
   * Fires on `tick` if possible (null when empty, reloading or between shots). `moveErr`: added spread, degrees;
   * `alt`: the Bucky's right click.
   */
  fire(tick: number, moveErr = 0, alt = false): Shot | null {
    if (!this.ready(tick)) return null;
    const ads = this.ads;
    const interval = this.clock(tick);

    const aim = this.recoil.aim(ads);
    const pellets = alt ? this.altPellets(aim, moveErr) : this.pellets(aim, moveErr);
    this.recoil.shot(ads, interval);
    this.ammo -= 1;
    if (this.ammo === 0) this.burstLeft = 0;
    if (ads && this.s.ads?.zoomLockAfterShotSeconds) this.zoomLockUntil = tick + Math.round(this.s.ads.zoomLockAfterShotSeconds * RATE);
    if (ads && this.s.ads?.unscopeAfterShot) this.zoom = 0;
    return { pellets, progress: aim.progress, alt };
  }

  private pellets(aim: Aim, moveErr: number): Pellet[] {
    const err = aim.err + moveErr;
    const n = Math.max(1, this.s.pelletsPerShot);
    const rolls: Roll[] = n > 1 && err > 0
      ? spacedRolls(n, this.s.pelletErrorRetries ?? 0, aim.power, this.rand)
      : Array.from({ length: n }, () => ({ angle: this.rand(), radius: this.rand() }));
    return rolls.map((r) => {
      const o = offset(r, err, aim.power);
      return { pitch: aim.pitch + o.pitch, yaw: aim.yaw + o.yaw };
    });
  }

  /** The slug goes where the gun points (only movement error); the pellets spread around the slug's line. */
  private altPellets(aim: Aim, moveErr: number): Pellet[] {
    const roll = (): Roll => {
      const radius = this.rand();
      return { radius, angle: this.rand() };
    };
    const slug = offset(roll(), moveErr, EVEN);
    const out = [{ pitch: aim.pitch + slug.pitch, yaw: aim.yaw + slug.yaw }];
    for (let i = 0; i < ALT_PELLETS; i++) out.push(offset(roll(), ALT_CONE + moveErr, EVEN));
    return out;
  }

  /** Moves the shot clock past a shot on `tick`; returns the seconds until the next shot (for the recoil). */
  private clock(tick: number): number {
    const b = this.burst;
    this.lastTick = tick;
    if (b) {
      if (this.burstLeft === 0) this.burstLeft = b.shotsPerEntry;
      this.burstLeft--;
      // after the last shot of a burst, the next one waits out the recovery too
      if (this.burstLeft === 0) this.lastTick = tick + Math.round(RATE * (1 / b.internalRatePerSecond + b.recoverySeconds)) - gapTicks(b);
      return gapTicks(b) * TICK;
    }
    const rate = this.s.firingRatePerSecond * (this.ads ? this.s.ads?.fireRateMultiplier ?? 1 : 1);
    const at = tick * TICK;
    this.due = (this.due > at - TICK + 1e-9 ? this.due : at) + (rate > 0 ? 1 / rate : 0);
    const next = Math.max(tick + 1, Math.ceil(this.due * RATE - 1e-6));
    return (next - tick) * TICK;
  }
}

/** Ticks between the shots of a burst. */
const gapTicks = (b: Burst) => Math.round(RATE / b.internalRatePerSecond);
