// Switch tracking: several balls drift around; keep the crosshair on one to wear it down, then switch to the next.
// A ball pops after `hold` seconds on it and a new one appears elsewhere. Trains tracking and target switching.
import * as THREE from 'three';

import { raySphere, type Target } from '@/features/range/engine/targets';
import { between, mean, ms, pct, spot } from '@/features/range/tasks/measure';
import type { Ctx, Result, Task } from '@/features/range/tasks/task';

export interface SwitchConfig {
  seconds: number;
  balls: number;
  radius: number;
  dist: number;
  /** Ball speed range, degrees per second. */
  speed: [number, number];
  /** Balls stay within ±yaw and ±pitch degrees. */
  yaw: number;
  pitch: number;
  /** Seconds on a ball to pop it. */
  hold: number;
}

interface Ball { yaw: number; pitch: number; vy: number; vp: number; left: number; turnAt: number }

export class SwitchTrackTask implements Task {
  readonly seconds: number;
  private balls = new Map<Target, Ball>();
  pops = 0;
  private on = 0;
  private total = 0;
  /** Time from a pop to getting on the next ball, ms. */
  private switches: number[] = [];
  private poppedAt = -1;

  constructor(private readonly c: SwitchConfig) {
    this.seconds = c.seconds;
  }

  private spawn(ctx: Ctx): void {
    const c = this.c;
    const b: Ball = { yaw: between(ctx.rand, -c.yaw, c.yaw), pitch: between(ctx.rand, -c.pitch, c.pitch), vy: 0, vp: 0, left: c.hold, turnAt: 0 };
    this.steer(ctx, b);
    const t = ctx.targets.spawn(spot(ctx.eye, b.yaw, b.pitch, c.dist), c.radius, ctx.now);
    this.balls.set(t, b);
  }

  /** A new random heading and speed, and when to change again. */
  private steer(ctx: Ctx, b: Ball): void {
    const a = ctx.rand() * Math.PI * 2;
    const v = between(ctx.rand, ...this.c.speed);
    b.vy = Math.cos(a) * v;
    b.vp = Math.sin(a) * v * 0.6;
    b.turnAt = ctx.now + between(ctx.rand, 0.6, 1.6);
  }

  start(ctx: Ctx): void {
    for (let i = 0; i < this.c.balls; i++) this.spawn(ctx);
  }

  update(ctx: Ctx, dt: number): boolean {
    const c = this.c;
    let onAny = false;
    for (const [t, b] of [...this.balls]) {
      if (ctx.now >= b.turnAt) this.steer(ctx, b);
      b.yaw += b.vy * dt;
      b.pitch += b.vp * dt;
      if (Math.abs(b.yaw) > c.yaw) b.vy = -Math.sign(b.yaw) * Math.abs(b.vy);
      if (Math.abs(b.pitch) > c.pitch) b.vp = -Math.sign(b.pitch) * Math.abs(b.vp);
      t.mesh.position.copy(spot(ctx.eye, b.yaw, b.pitch, c.dist));
      if (raySphere(ctx.eye, ctx.aim, t.mesh.position, t.radius) === null) continue;
      onAny = true;
      b.left -= dt;
      // the ball shrinks a little as it wears down
      t.radius = c.radius * (0.7 + 0.3 * Math.max(0, b.left / c.hold));
      t.mesh.scale.setScalar(t.radius);
      if (b.left <= 0) {
        this.pops++;
        this.poppedAt = ctx.now;
        ctx.effects.burst(t.mesh.position, c.radius, (t.mesh.material as THREE.MeshStandardMaterial).color.getHex());
        ctx.targets.remove(t);
        this.balls.delete(t);
        this.spawn(ctx);
      }
    }
    if (onAny && this.poppedAt >= 0 && ctx.now > this.poppedAt) {
      this.switches.push((ctx.now - this.poppedAt) * 1000);
      this.poppedAt = -1;
    }
    if (ctx.now > 0.5) {
      this.total += dt;
      if (onAny) this.on += dt;
    }
    return true;
  }

  shot(): void {}

  get onShare(): number {
    return this.total ? this.on / this.total : 0;
  }

  score(): number {
    return this.pops * 100 + Math.round(this.on * 10);
  }

  result(): Result {
    return {
      score: this.score(), accuracy: null,
      lines: [['Balls popped', String(this.pops)], ['On target', pct(this.onShare)], ['Switch time', this.switches.length ? ms(mean(this.switches)) : '–']],
      raw: {},
    };
  }
}
