// Angle holding against bots that come out from cover: wide swings, peeks, jiggles, crouch and jump peeks.
// Trades (kill one and the next swings in fast), one enemy that keeps coming back, or each bot once and a miss
// sends it back ("miss and it's gone"). Optional flashes before a swing, and bots that shoot back.
import * as THREE from 'three';

import { buildSpots, Cover, type Spot } from '@/features/range/tasks/arena';
import { BotActor } from '@/features/range/tasks/botActor';
import { Combat, hpLabel, type ShootBack } from '@/features/range/tasks/combat';
import { between } from '@/features/range/tasks/measure';
import { HIDE, plan, poseAt, retreat, type Move, type Plan } from '@/features/range/tasks/moves';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

export interface SwingConfig {
  seconds: number;
  /** Hiding spots (wall pieces). */
  spots: number;
  /** Distance to the spots, metres. */
  dist: [number, number];
  /** Moves the bots pick from. */
  moves: Move[];
  /** Walk speed (m/s) and seconds out in the open. */
  speed: number;
  hold: [number, number];
  /** Seconds before the next bot after a kill, and after a bot went back unharmed. */
  afterKill: [number, number];
  afterHide: [number, number];
  /** Each bot once, this many in all, and a miss sends the bot back. */
  once?: number;
  /** Chance a flash pops before a swing. */
  flash?: number;
  shootBack?: ShootBack;
}

interface Actor { bot: BotActor; spot: Spot; plan: Plan; start: number; openAt: number; lastShot: number; off: number }

const BREAK_AFTER_DEATH = 1.5;
/** A flash comes this long before the bot. */
const FLASH_LEAD = 0.3;

export class SwingTask implements Task {
  readonly seconds: number;
  private cover = new Cover();
  private spots: Spot[] = [];
  private combat!: Combat;
  private actor: Actor | null = null;
  private nextAt = 1;
  private lastSpot = -1;
  private shown = 0;
  private flashAt = Infinity;

  constructor(private readonly c: SwingConfig) {
    this.seconds = c.seconds;
  }

  start(ctx: Ctx): void {
    this.spots = buildSpots(ctx, this.cover, this.c.spots, this.c.dist);
    this.combat = new Combat(ctx, this.c.shootBack ?? null);
    this.schedule(ctx, [1, 1]);
  }

  /** The next bot comes after `wait`; sometimes a flash pops just before it. */
  private schedule(ctx: Ctx, wait: [number, number]): void {
    this.nextAt = ctx.now + between(ctx.rand, ...wait);
    this.flashAt = this.c.flash && ctx.rand() < this.c.flash ? this.nextAt - FLASH_LEAD : Infinity;
  }

  /** Bots shown so far (each-once drills end after the last). */
  get appeared(): number {
    return this.shown;
  }

  private pickSpot(ctx: Ctx): number {
    if (this.spots.length < 2) return 0;
    let i = this.lastSpot;
    while (i === this.lastSpot) i = Math.floor(ctx.rand() * this.spots.length);
    return i;
  }

  private send(ctx: Ctx): void {
    const i = this.pickSpot(ctx);
    this.lastSpot = i;
    const spot = this.spots[i];
    const move = this.c.moves[Math.floor(ctx.rand() * this.c.moves.length)];
    const p = plan(move, { speed: this.c.speed, hold: between(ctx.rand, ...this.c.hold) }, ctx.rand);
    const bot = new BotActor(ctx, new THREE.Vector3(spot.x, spot.y, spot.z));
    this.actor = { bot, spot, plan: p, start: ctx.now, openAt: -1, lastShot: -Infinity, off: 0 };
    this.shown++;
  }

  private clear(ctx: Ctx, wait: [number, number]): void {
    this.actor?.bot.remove(ctx);
    this.actor = null;
    this.schedule(ctx, wait);
  }

  update(ctx: Ctx, dt: number): boolean {
    this.combat.update(ctx, dt);
    const a = this.actor;
    if (!a) {
      if (this.c.once && this.shown >= this.c.once) return false;
      if (ctx.now >= this.flashAt) {
        this.combat.tint.pulse(0xffffff, 1, 0.35, 1.1);
        this.flashAt = Infinity;
      }
      if (ctx.now >= this.nextAt) this.send(ctx);
      return true;
    }
    const pose = poseAt(a.plan, ctx.now - a.start);
    a.off = pose.off;
    a.bot.moveTo(ctx, a.spot.x + a.spot.side * pose.off, dt, a.spot.y + pose.y, pose.crouch);
    if (pose.open && a.openAt < 0) a.openAt = ctx.now;
    if (pose.open) {
      a.lastShot = this.combat.fireBack(ctx, a.bot, ctx.now - a.openAt, a.lastShot);
      if (this.combat.dead) {
        this.clear(ctx, [BREAK_AFTER_DEATH, BREAK_AFTER_DEATH]);
        this.combat.heal();
        return true;
      }
    }
    if (pose.done) this.clear(ctx, this.c.afterHide);
    return true;
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    const a = this.actor;
    const hit = this.combat.shot(ctx, e, a ? [a.bot] : [], () => (a && a.openAt >= 0 ? a.openAt : (a?.start ?? ctx.now)))[0];
    if (!a) return;
    if (hit?.killed) {
      this.clear(ctx, this.c.afterKill);
      return;
    }
    // "miss and it's gone": a missed shot while it's out sends it straight back
    if (!hit && this.c.once && a.off > HIDE - 0.3) {
      a.plan = retreat(a.off, a.plan.crouch);
      a.start = ctx.now;
    }
  }

  score(): number {
    return this.combat.score();
  }

  label(): string {
    const parts = [hpLabel(this.combat), this.c.once ? `Bot ${Math.min(this.shown, this.c.once)} / ${this.c.once}` : ''];
    return parts.filter(Boolean).join(' · ');
  }

  dispose(ctx: Ctx): void {
    this.actor?.bot.remove(ctx);
    this.actor = null;
    this.cover.dispose(ctx);
    this.combat.dispose();
  }

  result(): Result {
    const c = this.combat;
    const lines = c.lines();
    if (this.c.once) lines.splice(1, 0, ['Bots killed', `${c.kills} of ${this.shown}`]);
    return { score: this.score(), accuracy: c.shots ? c.accuracy : null, lines, raw: {} };
  }
}
