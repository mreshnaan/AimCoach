// Clear the angles: bots hold some of the hiding spots, part of them showing past the cover. Kill them all to end
// the round; every round picks new spots. Trains pre-aiming corners and clearing one angle at a time. When bots
// shoot back, each starts its timer once you look its way.
import * as THREE from 'three';

import { buildSpots, Cover, type Spot } from '@/features/range/tasks/arena';
import { BotActor } from '@/features/range/tasks/botActor';
import { Combat, hpLabel, type ShootBack } from '@/features/range/tasks/combat';
import { mean, ms } from '@/features/range/tasks/measure';
import { HIDE } from '@/features/range/tasks/moves';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

export interface ClearConfig {
  seconds: number;
  /** Hiding spots in the arena, and bots each round. */
  spots: number;
  bots: number;
  dist: [number, number];
  /** Chance a bot holds crouched. */
  crouch: number;
  shootBack?: ShootBack;
}

interface Holder { bot: BotActor; seenAt: number; lastShot: number }

/** A bot looks at you once your crosshair is within this many degrees of it. */
const SEEN_DEG = 30;
const BETWEEN_ROUNDS = 0.8;

export class ClearTask implements Task {
  readonly seconds: number;
  private cover = new Cover();
  private spots: Spot[] = [];
  private combat!: Combat;
  private holders: Holder[] = [];
  private roundAt = 0;
  private nextRound = 0.6;
  rounds = 0;
  private times: number[] = [];

  constructor(private readonly c: ClearConfig) {
    this.seconds = c.seconds;
  }

  start(ctx: Ctx): void {
    this.spots = buildSpots(ctx, this.cover, this.c.spots, this.c.dist, 50);
    this.combat = new Combat(ctx, this.c.shootBack ?? null);
  }

  /** Bots left this round. */
  get left(): number {
    return this.holders.length;
  }

  private newRound(ctx: Ctx): void {
    // a fresh random set of spots
    for (const s of pickSome(this.spots, this.c.bots, ctx.rand)) {
      const crouch = ctx.rand() < this.c.crouch ? 0.66 : 1;
      // standing just past the edge: some of the body shows
      const off = HIDE + 0.25 + ctx.rand() * 0.35;
      const bot = new BotActor(ctx, new THREE.Vector3(s.x, s.y, s.z));
      bot.moveTo(ctx, s.x + s.side * off, 0, s.y, crouch);
      this.holders.push({ bot, seenAt: -1, lastShot: -Infinity });
    }
    this.roundAt = ctx.now;
    this.combat.heal();
  }

  private endRound(ctx: Ctx, cleared: boolean): void {
    for (const h of this.holders) h.bot.remove(ctx);
    this.holders = [];
    if (cleared) {
      this.rounds++;
      this.times.push((ctx.now - this.roundAt) * 1000);
    }
    this.nextRound = ctx.now + BETWEEN_ROUNDS;
  }

  update(ctx: Ctx, dt: number): boolean {
    this.combat.update(ctx, dt);
    if (!this.holders.length) {
      if (ctx.now >= this.nextRound) this.newRound(ctx);
      return true;
    }
    for (const h of this.holders) {
      h.bot.moveTo(ctx, h.bot.position.x, dt, h.bot.position.y, h.bot.bot.group.scale.y);
      if (h.seenAt < 0 && THREE.MathUtils.radToDeg(ctx.aim.angleTo(h.bot.head.clone().sub(ctx.eye))) < SEEN_DEG) h.seenAt = ctx.now;
      if (h.seenAt >= 0) h.lastShot = this.combat.fireBack(ctx, h.bot, ctx.now - h.seenAt, h.lastShot);
    }
    // dying loses the round
    if (this.combat.dead) this.endRound(ctx, false);
    return true;
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    const dead = this.combat.shot(ctx, e, this.holders.map((h) => h.bot), () => this.roundAt).filter((h) => h.killed).map((h) => h.bot);
    if (!dead.length) return;
    for (const bot of dead) bot.remove(ctx);
    this.holders = this.holders.filter((h) => !dead.includes(h.bot));
    if (!this.holders.length) this.endRound(ctx, true);
  }

  score(): number {
    return this.combat.score() + this.rounds * 200;
  }

  label(): string {
    const round = this.holders.length ? `Round ${this.rounds + 1} · ${this.holders.length} left` : '';
    return [hpLabel(this.combat), round].filter(Boolean).join(' · ');
  }

  dispose(ctx: Ctx): void {
    for (const h of this.holders) h.bot.remove(ctx);
    this.holders = [];
    this.cover.dispose(ctx);
    this.combat.dispose();
  }

  result(): Result {
    const c = this.combat;
    const lines: [string, string][] = [['Rounds cleared', String(this.rounds)], ['Time per round', this.times.length ? ms(mean(this.times)) : '–'],
      ...c.lines().filter(([k]) => k !== 'Time to kill')];
    return { score: this.score(), accuracy: c.shots ? c.accuracy : null, lines, raw: {} };
  }
}

/** `n` different items in random order (partial Fisher-Yates). */
export function pickSome<T>(items: T[], n: number, rand: () => number): T[] {
  const a = [...items];
  const k = Math.min(n, a.length);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rand() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}
