// Bot Strafe: training bots strafe between round pillars, stopping briefly when they change direction
// (counter-strafe) like players do. A headshot kills; body hits take four. Killed bots come back in a moment.
import * as THREE from 'three';

import { Cover } from '@/features/range/tasks/arena';
import { BotActor } from '@/features/range/tasks/botActor';
import { Combat } from '@/features/range/tasks/combat';
import { between } from '@/features/range/tasks/measure';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

export interface StrafeConfig {
  seconds: number;
  bots: number;
  /** Strafe speed, metres per second. */
  speed: number;
  /** Seconds between direction changes. */
  turn: [number, number];
  /** Bots stay within ±width metres of the centre line. */
  width: number;
}

const DIST = [12, 13.5, 15];
const PILLARS: [number, number][] = [[-4.5, -17], [0, -18], [4.5, -17]];
/** Stop this long when changing direction (counter-strafe). */
const STOP = 0.09;
const RESPAWN = 0.6;

interface Lane { bot: BotActor | null; x: number; dir: number; turnAt: number; stopUntil: number; back: number; spawnedAt: number }

export class BotStrafeTask implements Task {
  readonly seconds: number;
  private lanes: Lane[] = [];
  private cover = new Cover();
  private combat!: Combat;

  constructor(private readonly c: StrafeConfig) {
    this.seconds = c.seconds;
  }

  start(ctx: Ctx): void {
    this.combat = new Combat(ctx);
    for (const [x, z] of PILLARS) this.cover.pillar(ctx, x, z);
    for (let i = 0; i < this.c.bots; i++) {
      this.lanes.push({ bot: null, x: 0, dir: 1, turnAt: 0, stopUntil: 0, back: 0, spawnedAt: 0 });
      this.spawn(ctx, this.lanes[i], i);
    }
  }

  private spawn(ctx: Ctx, lane: Lane, i: number): void {
    lane.x = between(ctx.rand, -this.c.width, this.c.width);
    lane.dir = ctx.rand() < 0.5 ? -1 : 1;
    lane.turnAt = ctx.now + between(ctx.rand, ...this.c.turn);
    lane.spawnedAt = ctx.now;
    lane.bot = new BotActor(ctx, new THREE.Vector3(lane.x, 0, -DIST[i % DIST.length]));
  }

  update(ctx: Ctx, dt: number): boolean {
    this.combat.update(ctx, dt);
    this.lanes.forEach((lane, i) => {
      if (!lane.bot) {
        if (ctx.now >= lane.back) this.spawn(ctx, lane, i);
        return;
      }
      if (ctx.now >= lane.turnAt) {
        lane.dir = -lane.dir;
        lane.stopUntil = ctx.now + STOP;
        lane.turnAt = ctx.now + between(ctx.rand, ...this.c.turn);
      }
      if (ctx.now >= lane.stopUntil) lane.x += lane.dir * this.c.speed * dt;
      if (Math.abs(lane.x) > this.c.width) {
        lane.x = Math.sign(lane.x) * this.c.width;
        lane.dir = -Math.sign(lane.x);
      }
      lane.bot.moveTo(ctx, lane.x, dt);
    });
    return true;
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    const live = this.lanes.filter((l) => l.bot);
    for (const hit of this.combat.shot(ctx, e, live.map((l) => l.bot!), (b) => live.find((l) => l.bot === b)!.spawnedAt)) {
      if (!hit.killed) continue;
      const lane = live.find((l) => l.bot === hit.bot)!;
      hit.bot.remove(ctx);
      lane.bot = null;
      lane.back = ctx.now + RESPAWN;
    }
  }

  score(): number {
    return this.combat.score();
  }

  dispose(ctx: Ctx): void {
    for (const lane of this.lanes) lane.bot?.remove(ctx);
    this.lanes = [];
    this.cover.dispose(ctx);
    this.combat.dispose();
  }

  result(): Result {
    const c = this.combat;
    return { score: this.score(), accuracy: c.shots ? c.accuracy : null, lines: c.lines(), raw: {} };
  }
}
