// Click-the-ball tasks: several at once, one at a time back to the centre, small short hops, or moving balls.
import * as THREE from 'three';

import type { Target } from '@/features/range/engine/targets';
import { angles, between, Clicks, ms, pct, spot } from '@/features/range/tasks/measure';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

export interface ClickConfig {
  seconds: number;
  /** Balls on screen at once. */
  balls: number;
  /** Ball radius, metres. */
  radius: number;
  /** Distance to the balls, metres. */
  dist: number;
  /** Balls appear within ±yaw and ±pitch degrees of straight ahead. */
  yaw: number;
  pitch: number;
  /** random: anywhere; center: alternate centre and anywhere; hop: a short move from the last ball. */
  next: 'random' | 'center' | 'hop';
  /** Least angle between balls, degrees. */
  gap: number;
  /** Ball speed range, degrees per second (moving balls). */
  speed?: [number, number];
  /** Seconds a ball lasts before it vanishes (counted as missed); none = until shot. */
  life?: number;
  /** Balls shrink to a third of their size over their life. */
  shrink?: boolean;
  /** The coach skill this task measures. */
  coach?: 'flick' | 'precision';
}

interface Spawned { at: { yaw: number; pitch: number }; from: { yaw: number; pitch: number }; yawSpeed: number; pitchSpeed: number }

export class ClickTask implements Task {
  readonly seconds: number;
  readonly clicks = new Clicks();
  private points = 0;
  private info = new Map<number, Spawned>();
  private lastAt = { yaw: 0, pitch: 0 };
  private wasCenter = false;
  /** Balls that ran out of time. */
  expired = 0;

  constructor(private readonly c: ClickConfig) {
    this.seconds = c.seconds;
  }

  private pick(ctx: Ctx): { yaw: number; pitch: number } {
    const c = this.c;
    if (c.next === 'center' && !this.wasCenter) {
      this.wasCenter = true;
      return { yaw: 0, pitch: 0 };
    }
    this.wasCenter = false;
    const taken = ctx.targets.list.map((t) => this.info.get(t.id)!.at);
    let best = { yaw: 0, pitch: 0 };
    for (let tries = 0; tries < 30; tries++) {
      let p: { yaw: number; pitch: number };
      if (c.next === 'hop') {
        const a = ctx.rand() * Math.PI * 2;
        const d = between(ctx.rand, c.gap, c.gap * 3);
        p = { yaw: clamp(this.lastAt.yaw + Math.cos(a) * d, c.yaw), pitch: clamp(this.lastAt.pitch + Math.sin(a) * d, c.pitch) };
      } else {
        p = { yaw: between(ctx.rand, -c.yaw, c.yaw), pitch: between(ctx.rand, -c.pitch, c.pitch) };
      }
      best = p;
      const near = [...taken, ...(c.next === 'center' ? [] : [this.lastAt])].some((q) => Math.hypot(q.yaw - p.yaw, q.pitch - p.pitch) < c.gap);
      if (!near) break;
    }
    return best;
  }

  private spawn(ctx: Ctx): void {
    const at = this.pick(ctx);
    const [lo, hi] = this.c.speed ?? [0, 0];
    const dir = ctx.rand() * Math.PI * 2;
    const v = between(ctx.rand, lo, hi);
    const t = ctx.targets.spawn(spot(ctx.eye, at.yaw, at.pitch, this.c.dist), this.c.radius, ctx.now);
    this.info.set(t.id, { at, from: angles(ctx.aim), yawSpeed: Math.cos(dir) * v, pitchSpeed: Math.sin(dir) * v * 0.5 });
    this.lastAt = at;
  }

  start(ctx: Ctx): void {
    for (let i = 0; i < this.c.balls; i++) this.spawn(ctx);
  }

  update(ctx: Ctx, dt: number): boolean {
    if (this.c.life) this.age(ctx);
    if (!this.c.speed) return true;
    for (const t of ctx.targets.list) {
      const s = this.info.get(t.id)!;
      s.at.yaw += s.yawSpeed * dt;
      s.at.pitch += s.pitchSpeed * dt;
      if (Math.abs(s.at.yaw) > this.c.yaw) s.yawSpeed = -Math.sign(s.at.yaw) * Math.abs(s.yawSpeed);
      if (Math.abs(s.at.pitch) > this.c.pitch) s.pitchSpeed = -Math.sign(s.at.pitch) * Math.abs(s.pitchSpeed);
      t.mesh.position.copy(spot(ctx.eye, s.at.yaw, s.at.pitch, this.c.dist));
    }
    return true;
  }

  /** Shrinks balls with their age and replaces the ones that ran out of time. */
  private age(ctx: Ctx): void {
    const life = this.c.life!;
    for (const t of [...ctx.targets.list]) {
      const k = (ctx.now - t.spawnedAt) / life;
      if (k >= 1) {
        this.expired++;
        this.info.delete(t.id);
        ctx.targets.remove(t);
        this.spawn(ctx);
      } else if (this.c.shrink) {
        t.radius = this.c.radius * (1 - k * 0.66);
        t.mesh.scale.setScalar(t.radius);
      }
    }
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    const hit = e.hits[0]?.target as Target | undefined;
    if (!hit) {
      const near = nearest(ctx, e.dir, this.info);
      if (near) this.clicks.miss(near.from, near.at, angles(e.dir));
      else this.clicks.shots++;
      this.points = Math.max(0, this.points - 25);
      return;
    }
    const took = ctx.now - hit.spawnedAt;
    this.clicks.hit(took);
    this.points += 60 + Math.round(90 * Math.max(0, 1 - took / 1.5));
    this.info.delete(hit.id);
    ctx.targets.remove(hit);
    ctx.effects.burst(hit.mesh.position, hit.radius, (hit.mesh.material as THREE.MeshStandardMaterial).color.getHex());
    this.spawn(ctx);
  }

  score(): number {
    return this.points;
  }

  result(): Result {
    const s = this.clicks.stats();
    return {
      score: this.points, accuracy: s.shots ? s.acc : null,
      lines: [['Hits', String(s.hits)], ['Accuracy', pct(s.acc)], ['Time per target', ms(s.t)], ['Overshoots / undershoots', `${s.over} / ${s.under}`],
        ...(this.c.life ? [['Missed (ran out of time)', String(this.expired)] as [string, string]] : [])],
      raw: this.c.coach ? { [this.c.coach]: s } : {},
    };
  }
}

const clamp = (x: number, lim: number) => Math.max(-lim, Math.min(lim, x));

/** The ball nearest to the shot, to judge the miss against. */
function nearest(ctx: Ctx, dir: THREE.Vector3, info: Map<number, Spawned>): Spawned | null {
  let best: Spawned | null = null;
  let bestAngle = Infinity;
  for (const t of ctx.targets.list) {
    const a = dir.angleTo(t.mesh.position.clone().sub(ctx.eye));
    if (a < bestAngle) {
      bestAngle = a;
      best = info.get(t.id) ?? null;
    }
  }
  return best;
}
