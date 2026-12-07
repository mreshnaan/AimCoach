// A gun's recoil behind one small interface, so the weapon doesn't care which model drives it:
// GameRecoil (openvaim's game model, from the gun's own table) or CurveRecoil (the older curve model, used for
// the built-in rifle when no weapon pack is imported).
import { curveAt, recovered, type Curve } from '@/features/range/engine/curve';
import { advance, aimNow, cameraNow, createSpray, shoot, type Aim, type GameGun, type SprayState } from '@/features/range/engine/recoil/game';

export type { Aim };

export interface RecoilModel {
  /** Time passes. `ads`: aiming down sights (scoped tables and ADS multipliers). */
  advance(dt: number, ads: boolean): void;
  /** Where the next bullet goes relative to the crosshair's rest point, and its spread. */
  aim(ads: boolean): Aim;
  /** How far the view is pushed (the crosshair moves with it). */
  camera(ads: boolean): { pitch: number; yaw: number };
  /** A shot was fired; the next one comes in `interval` seconds at the earliest. */
  shot(ads: boolean, interval: number): void;
  /** Movement state (walk/still, run, air, crouch): picks the recoil table row. */
  move: number;
  /** Spray progress at rest from the hip, and scoped: what steadies the movement error. */
  stability(): { hip: number; zoomed: number };
}

export class GameRecoil implements RecoilModel {
  move = 0;
  private hip: SprayState;
  private scope: SprayState | null;

  /** `scoped`: the sniper table used while scoped in, when the gun has one. */
  constructor(private readonly gun: GameGun, private readonly scoped: GameGun | null, private readonly rand: () => number) {
    this.hip = createSpray(gun, 0, false);
    this.scope = scoped ? createSpray(scoped, 0, false) : null;
  }

  /** The spray state and table in use. */
  private pick(ads: boolean): [SprayState, GameGun] {
    return ads && this.scope && this.scoped ? [this.scope, this.scoped] : [this.hip, this.gun];
  }

  advance(dt: number, ads: boolean): void {
    // both run all the time, like the game
    advance(this.hip, this.gun, dt, this.move, ads);
    if (this.scope && this.scoped) advance(this.scope, this.scoped, dt, this.move, ads);
  }

  aim(ads: boolean): Aim {
    const [st, g] = this.pick(ads);
    return aimNow(st, g, this.move, ads);
  }

  camera(ads: boolean): { pitch: number; yaw: number } {
    const [st, g] = this.pick(ads);
    return cameraNow(st, g, this.move, ads);
  }

  shot(ads: boolean, interval: number): void {
    const [st, g] = this.pick(ads);
    shoot(st, g, this.move, interval, this.rand);
  }

  stability(): { hip: number; zoomed: number } {
    const hip = aimNow(this.hip, this.gun, 0, false).progress;
    return { hip, zoomed: this.scope && this.scoped ? aimNow(this.scope, this.scoped, 0, true).progress : hip };
  }
}

/** The older curve model's inputs (the gun table's stability curves). */
export interface CurveSpec {
  magazineSize: number;
  errorCurve: Curve;
  recoveryCurve: Curve;
  pitchCurve: Curve;
  yawCurve: Curve;
  yawSwitch: { protectedBulletCount: number; timeToSwitchSeconds: number; baseSwitchChance: number };
  ads: {
    pitchRecoilMultiplier: number; yawRecoilMultiplier: number; errorMultiplier: number; errorAddendDegrees: number;
    errorCurveOverride: Curve | null; pitchCurveOverride: Curve | null; yawCurveOverride: Curve | null; recoveryCurveOverride: Curve | null;
    cameraFollowPercent: number;
  } | null;
}

/** The curve values are scaled by this to degrees. */
const SCALE = 0.55;
/** An even spread over the error disc. */
const EVEN = 0.5;

export class CurveRecoil implements RecoilModel {
  move = 0;
  private clock = 0;
  /** Spray progress right after the last shot, and when it was (plus the gap to the next shot). */
  private progress = 0;
  private restFrom = -Infinity;
  private side = 1;
  private lastSwitch = 0;
  /** Sideways kick built up, degrees. */
  private yaw = 0;

  constructor(private readonly s: CurveSpec, private readonly rand: () => number) {}

  private curve(ads: boolean, hip: Curve, over: Curve | null | undefined): Curve {
    return ads && over ? over : hip;
  }

  private current(ads: boolean): number {
    return recovered(this.curve(ads, this.s.recoveryCurve, this.s.ads?.recoveryCurveOverride), this.progress, this.clock - this.restFrom);
  }

  advance(dt: number): void {
    this.clock += dt;
  }

  aim(ads: boolean): Aim {
    const p = this.current(ads);
    const a = ads ? this.s.ads : null;
    const pitch = curveAt(this.curve(ads, this.s.pitchCurve, a?.pitchCurveOverride), p) * SCALE * (a?.pitchRecoilMultiplier ?? 1);
    const yaw = this.progress > 0 ? this.yaw * (p / this.progress) * (a?.yawRecoilMultiplier ?? 1) : 0;
    let err = curveAt(this.s.errorCurve, p);
    if (a) err = a.errorCurveOverride ? curveAt(a.errorCurveOverride, p) : err * a.errorMultiplier + a.errorAddendDegrees;
    return { pitch, yaw, err: Math.max(0, err), power: EVEN, progress: p };
  }

  camera(ads: boolean): { pitch: number; yaw: number } {
    const a = this.aim(ads);
    const follow = ads ? this.s.ads?.cameraFollowPercent ?? 0.8 : 0.5;
    return { pitch: a.pitch * follow, yaw: a.yaw * follow };
  }

  stability(): { hip: number; zoomed: number } {
    const p = this.current(false);
    return { hip: p, zoomed: p };
  }

  shot(ads: boolean, interval: number): void {
    const p = this.current(ads);
    this.yaw = this.progress > 0 ? this.yaw * (p / this.progress) : 0;
    const sw = this.s.yawSwitch;
    if (p >= sw.protectedBulletCount && this.clock - this.lastSwitch >= sw.timeToSwitchSeconds && this.rand() < sw.baseSwitchChance) {
      this.side = -this.side;
      this.lastSwitch = this.clock;
    }
    const yawCurve = this.curve(ads, this.s.yawCurve, this.s.ads?.yawCurveOverride);
    this.yaw += (curveAt(yawCurve, p + 1) - curveAt(yawCurve, p)) * SCALE * this.side;
    this.progress = Math.min(this.s.magazineSize, p + 1);
    // recovery starts once the next shot would have been due
    this.restFrom = this.clock + interval;
  }
}
