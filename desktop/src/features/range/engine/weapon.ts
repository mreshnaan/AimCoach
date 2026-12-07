// One gun's shooting: magazine, reload, fire rate (a steady cadence while the trigger is held), aim-down-sights
// bursts and scope lock, and bullets spread inside the error cone. Recoil comes from a RecoilModel.
import type { Curve } from '@/features/range/engine/curve';
import type { GameGun } from '@/features/range/engine/recoil/game';
import { CurveRecoil, GameRecoil, type RecoilModel } from '@/features/range/engine/recoil/model';
import { offset, spacedRolls, type Roll } from '@/features/range/engine/recoil/spread';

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
export interface Shot { pellets: Pellet[]; progress: number }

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
  private nextAt = 0;
  private burstLeft = 0;
  private reloadEnd = 0;
  private zoomLockUntil = 0;

  constructor(gun: GunSpec, private readonly rand: () => number = Math.random) {
    this.s = gun.stability;
    this.recoil = recoilFor(gun, rand);
    this.ammo = this.s.magazineSize;
  }

  private get ads(): boolean {
    return this.zoom > 0;
  }

  /** Seconds between shots now. */
  private get interval(): number {
    return 1 / (this.s.firingRatePerSecond * (this.ads ? this.s.ads?.fireRateMultiplier ?? 1 : 1));
  }

  reloading(now: number): boolean {
    return now < this.reloadEnd;
  }

  reload(now: number): void {
    if (this.reloading(now) || this.ammo === this.s.magazineSize) return;
    this.reloadEnd = now + this.s.reloadSeconds;
    this.zoom = 0;
    this.burstLeft = 0;
  }

  /** Called every frame: time passes for the recoil, and a reload finishes. */
  update(now: number, dt: number): void {
    if (this.reloadEnd > 0 && now >= this.reloadEnd) {
      this.ammo = this.s.magazineSize;
      this.reloadEnd = 0;
    }
    this.recoil.advance(dt, this.ads);
  }

  ready(now: number): boolean {
    return this.ammo > 0 && !this.reloading(now) && now >= this.nextAt - 1e-6;
  }

  /** A burst is under way: its other shots fire on their own. */
  get bursting(): boolean {
    return this.burstLeft > 0;
  }

  /** Can't scope in yet after a scoped shot. */
  zoomLocked(now: number): boolean {
    return now < this.zoomLockUntil;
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

  /** Fires if possible; null when empty, reloading or between shots. */
  fire(now: number): Shot | null {
    if (!this.ready(now)) return null;
    const ads = this.ads;
    const burst = ads ? this.s.ads?.burst ?? null : null;
    let gap = this.interval;
    let climb = gap;
    if (burst) {
      if (this.burstLeft === 0) this.burstLeft = burst.shotsPerEntry;
      this.burstLeft--;
      climb = 1 / burst.internalRatePerSecond;
      gap = climb + (this.burstLeft === 0 ? burst.recoverySeconds : 0);
    }
    // keep the rhythm while firing continuously (frames don't line up with shots), else start from now
    const from = now - this.nextAt < gap ? Math.max(this.nextAt, now - gap) : now;
    this.nextAt = from + gap;

    const aim = this.recoil.aim(ads);
    const n = Math.max(1, this.s.pelletsPerShot);
    const rolls: Roll[] = n > 1 && aim.err > 0
      ? spacedRolls(n, this.s.pelletErrorRetries ?? 0, aim.power, this.rand)
      : Array.from({ length: n }, () => ({ angle: this.rand(), radius: this.rand() }));
    const pellets = rolls.map((r) => {
      const o = offset(r, aim.err, aim.power);
      return { pitch: aim.pitch + o.pitch, yaw: aim.yaw + o.yaw };
    });
    this.recoil.shot(ads, climb);
    this.ammo -= 1;
    if (this.ammo === 0) this.burstLeft = 0;
    if (ads && this.s.ads?.zoomLockAfterShotSeconds) this.zoomLockUntil = now + this.s.ads.zoomLockAfterShotSeconds;
    if (ads && this.s.ads?.unscopeAfterShot) this.zoom = 0;
    return { pellets, progress: aim.progress };
  }
}
