// Bot Strafe: training bots strafe between round pillars, stopping briefly when they change direction
// (counter-strafe) like players do. A headshot kills; body hits take four. Killed bots come back in a moment.
import * as THREE from 'three';

import { BotActor, damage, HEAD } from '@/features/range/tasks/botActor';
import { between, mean, ms, pct } from '@/features/range/tasks/measure';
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
  private pillars: THREE.Mesh[] = [];
  private kills = 0;
  private headKills = 0;
  private shots = 0;
  private hits = 0;
  private ttk: number[] = [];

  constructor(private readonly c: StrafeConfig) {
    this.seconds = c.seconds;
  }

  start(ctx: Ctx): void {
    const geo = new THREE.CylinderGeometry(0.7, 0.7, 6, 28);
    const mat = new THREE.MeshStandardMaterial({ color: 0x343a43, roughness: 0.8 });
    for (const [x, z] of PILLARS) {
      const p = new THREE.Mesh(geo, mat);
      p.position.set(x, 3, z);
      ctx.scene.add(p);
      this.pillars.push(p);
    }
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
    this.shots++;
    if (e.hits.length) this.hits++;
    for (const lane of this.lanes) {
      const bot = lane.bot;
      const hit = bot && (e.hits.find((h) => h.target.tag === HEAD && bot.owns(h.target)) ?? e.hits.find((h) => bot.owns(h.target)));
      if (!bot || !hit) continue;
      const head = hit.target.tag === HEAD;
      bot.hp -= damage(head);
      if (bot.hp > 0) continue;
      this.kills++;
      if (head) this.headKills++;
      this.ttk.push((ctx.now - lane.spawnedAt) * 1000);
      bot.remove(ctx);
      lane.bot = null;
      lane.back = ctx.now + RESPAWN;
    }
  }

  score(): number {
    return this.kills * 100 + this.headKills * 50;
  }

  dispose(ctx: Ctx): void {
    for (const lane of this.lanes) lane.bot?.remove(ctx);
    for (const p of this.pillars) p.removeFromParent();
    this.lanes = [];
    this.pillars = [];
  }

  result(): Result {
    const acc = this.shots ? this.hits / this.shots : 0;
    return {
      score: this.score(), accuracy: this.shots ? acc : null,
      lines: [['Kills', String(this.kills)], ['Headshot kills', `${this.headKills} (${pct(this.kills ? this.headKills / this.kills : 0)})`],
        ['Accuracy', pct(acc)], ['Time to kill', this.ttk.length ? ms(mean(this.ttk)) : '–']],
      raw: {},
    };
  }
}
