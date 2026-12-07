// One gun's shooting: fire rate, magazine, reload, spray pattern (pitch/yaw curves with recovery), spread and pellets.
import { curveAt, recovered, type Curve } from '@/features/range/engine/curve';

/** The game's curve values are scaled by this to degrees. */
const SCALE = 0.55;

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
  /** Share of the recoil the view follows while aiming down sights. */
  cameraFollowPercent: number;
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
}

/** Direction of one bullet, in degrees away from where the crosshair points (up and right are positive). */
export interface Pellet { pitch: number; yaw: number }
export interface Shot { pellets: Pellet[]; progress: number }

export class Weapon {
  ammo: number;
  private progress = 0; // spray progress right after the last shot
  private lastShot = -Infinity;
  private yawSign = 1;
  private lastSwitch = 0;
  private yaw = 0; // accumulated sideways kick, degrees
  private reloadEnd = 0;

  constructor(readonly s: Stability, private readonly rand: () => number = Math.random) {
    this.ammo = s.magazineSize;
  }

  /** Scope level (0 = hip). */
  zoom = 0;

  private pick<T>(hip: T, override: T | null | undefined): T {
    return this.zoom > 0 && override ? override : hip;
  }

  private get rate(): number {
    return this.s.firingRatePerSecond * (this.zoom > 0 ? this.s.ads?.fireRateMultiplier ?? 1 : 1);
  }

  reloading(now: number): boolean {
    return now < this.reloadEnd;
  }

  reload(now: number): void {
    if (this.reloading(now) || this.ammo === this.s.magazineSize) return;
    this.reloadEnd = now + this.s.reloadSeconds;
    this.zoom = 0;
  }

  /** Called every frame: finishes a reload. */
  update(now: number): void {
    if (this.reloadEnd > 0 && now >= this.reloadEnd) {
      this.ammo = this.s.magazineSize;
      this.reloadEnd = 0;
      this.progress = 0;
      this.yaw = 0;
    }
  }

  ready(now: number): boolean {
    return this.ammo > 0 && !this.reloading(now) && now - this.lastShot >= 1 / this.rate - 1e-6;
  }

  /** Spray progress now (it recovers while not shooting). */
  current(now: number): number {
    const rec = this.pick(this.s.recoveryCurve, this.s.ads?.recoveryCurveOverride);
    return recovered(rec, this.progress, now - this.lastShot - 1 / this.rate);
  }

  /** Where recoil has pushed the crosshair right now, degrees. */
  kick(now: number): Pellet {
    const p = this.current(now);
    const ads = this.zoom > 0 ? this.s.ads : null;
    const pitch = curveAt(this.pick(this.s.pitchCurve, ads?.pitchCurveOverride), p) * SCALE * (ads?.pitchRecoilMultiplier ?? 1);
    const yaw = this.progress > 0 ? this.yaw * (p / this.progress) * (ads?.yawRecoilMultiplier ?? 1) : 0;
    return { pitch, yaw };
  }

  /** Random cone size for the next bullet, degrees. */
  error(progress: number): number {
    const ads = this.zoom > 0 ? this.s.ads : null;
    if (!ads) return Math.max(0, curveAt(this.s.errorCurve, progress));
    if (ads.errorCurveOverride) return Math.max(0, curveAt(ads.errorCurveOverride, progress));
    return Math.max(0, curveAt(this.s.errorCurve, progress) * ads.errorMultiplier + ads.errorAddendDegrees);
  }

  /** Fires if possible; null when empty, reloading or between shots. */
  fire(now: number): Shot | null {
    if (!this.ready(now)) return null;
    const p = this.current(now);
    this.yaw = this.progress > 0 ? this.yaw * (p / this.progress) : 0;
    const sw = this.s.yawSwitch;
    if (p >= sw.protectedBulletCount && now - this.lastSwitch >= sw.timeToSwitchSeconds && this.rand() < sw.baseSwitchChance) {
      this.yawSign = -this.yawSign;
      this.lastSwitch = now;
    }
    const yawCurve = this.pick(this.s.yawCurve, this.s.ads?.yawCurveOverride);
    const aim = this.kick(now);
    const cone = this.error(p);
    const pellets = Array.from({ length: Math.max(1, this.s.pelletsPerShot) }, () => {
      const r = cone * Math.sqrt(this.rand());
      const a = this.rand() * Math.PI * 2;
      return { pitch: aim.pitch + r * Math.sin(a), yaw: aim.yaw + r * Math.cos(a) };
    });
    this.yaw += (curveAt(yawCurve, p + 1) - curveAt(yawCurve, p)) * SCALE * this.yawSign;
    this.progress = Math.min(this.s.magazineSize, p + 1);
    this.lastShot = now;
    this.ammo -= 1;
    if (this.zoom > 0 && this.s.ads?.unscopeAfterShot) this.zoom = 0;
    return { pellets, progress: p };
  }
}
