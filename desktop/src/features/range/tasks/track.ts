// Strafe tracking: keep the crosshair on a ball that strafes left and right with sudden turns.
import { raySphere } from '@/features/range/engine/targets';
import { between, pct, spot } from '@/features/range/tasks/measure';
import type { Ctx, Result, Task } from '@/features/range/tasks/task';

export interface TrackConfig {
  seconds: number;
  radius: number;
  dist: number;
  /** Strafe speed range, degrees per second. */
  speed: [number, number];
  /** Seconds between direction changes. */
  turn: [number, number];
  /** Strafes within ±yaw degrees. */
  yaw: number;
  /** Also moves up and down (degrees of bob), 0 = flat strafe. */
  bob: number;
  coach: boolean;
}

export class TrackTask implements Task {
  readonly seconds: number;
  private yaw = 0;
  private speed = 0;
  private turnAt = 0;
  private on = 0;
  private total = 0;
  private phase = 0;

  constructor(private readonly c: TrackConfig) {
    this.seconds = c.seconds;
  }

  start(ctx: Ctx): void {
    this.speed = between(ctx.rand, ...this.c.speed) * (ctx.rand() < 0.5 ? -1 : 1);
    this.turnAt = between(ctx.rand, ...this.c.turn);
    ctx.targets.spawn(spot(ctx.eye, 0, 0, this.c.dist), this.c.radius, 0);
  }

  update(ctx: Ctx, dt: number): boolean {
    const t = ctx.targets.list[0];
    if (!t) return false;
    if (ctx.now >= this.turnAt) {
      this.speed = -Math.sign(this.speed) * between(ctx.rand, ...this.c.speed);
      this.turnAt = ctx.now + between(ctx.rand, ...this.c.turn);
    }
    this.yaw += this.speed * dt;
    if (Math.abs(this.yaw) > this.c.yaw) this.speed = -Math.sign(this.yaw) * Math.abs(this.speed);
    this.phase += dt * 1.7;
    t.mesh.position.copy(spot(ctx.eye, this.yaw, Math.sin(this.phase) * this.c.bob, this.c.dist));
    // the first half second is for finding the ball
    if (ctx.now > 0.5) {
      this.total += dt;
      if (raySphere(ctx.eye, ctx.aim, t.mesh.position, t.radius) !== null) this.on += dt;
    }
    return true;
  }

  shot(): void {}

  get onShare(): number {
    return this.total ? this.on / this.total : 0;
  }

  score(): number {
    return Math.round(this.on * 100);
  }

  result(): Result {
    return {
      score: this.score(), accuracy: this.onShare,
      lines: [['On target', pct(this.onShare)], ['Seconds on target', this.on.toFixed(1)]],
      raw: this.c.coach ? { tracking: { on: this.onShare } } : {},
    };
  }
}
