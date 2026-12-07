// Shared bookkeeping for bot drills: which bot a shot hit, damage and kills, time to kill, and (when bots shoot
// back) the player's health, the red wash when hit and the bot's tracer.
import { BotActor, damage, HEAD } from '@/features/range/tasks/botActor';
import { mean, ms, pct } from '@/features/range/tasks/measure';
import { Tint } from '@/features/range/tasks/tint';
import type { Ctx, ShotEvent } from '@/features/range/tasks/task';

export interface ShootBack {
  /** Seconds a bot must be in the open before its first shot lands (its reaction time). */
  after: number;
  /** Seconds between its shots after that. */
  every: number;
  /** Damage per shot (you have 100). */
  damage: number;
}

export interface Hit {
  bot: BotActor;
  head: boolean;
  killed: boolean;
}

export class Combat {
  readonly tint: Tint;
  hp = 100;
  kills = 0;
  headKills = 0;
  shots = 0;
  hits = 0;
  deaths = 0;
  /** Time from a bot showing to its death, ms. */
  ttk: number[] = [];

  constructor(ctx: Ctx, readonly shootBack: ShootBack | null = null) {
    this.tint = new Tint(ctx);
  }

  get dead(): boolean {
    return this.hp <= 0;
  }

  /** Applies one shot to `bots` (head hits first). `shownAt` gives when a bot came into view, for time to kill. */
  shot(ctx: Ctx, e: ShotEvent, bots: BotActor[], shownAt: (b: BotActor) => number): Hit | null {
    this.shots++;
    for (const bot of bots) {
      const hit = e.hits.find((h) => h.target.tag === HEAD && bot.owns(h.target)) ?? e.hits.find((h) => bot.owns(h.target));
      if (!hit) continue;
      this.hits++;
      const head = hit.target.tag === HEAD;
      bot.hp -= damage(head);
      const killed = bot.hp <= 0;
      if (killed) {
        this.kills++;
        if (head) this.headKills++;
        this.ttk.push((ctx.now - shownAt(bot)) * 1000);
      }
      return { bot, head, killed };
    }
    return null;
  }

  /**
   * A bot that has been in the open for `exposed` seconds fires at the player when its shot is due. `lastShot`
   * holds when it last fired; returns the new value.
   */
  fireBack(ctx: Ctx, bot: BotActor, exposed: number, lastShot: number): number {
    const s = this.shootBack;
    if (!s || this.dead || exposed < s.after || ctx.now - lastShot < s.every) return lastShot;
    this.hp = Math.max(0, this.hp - s.damage);
    if (this.dead) this.deaths++;
    this.tint.pulse(0xd2142a, this.dead ? 0.6 : 0.35, 0.05, 0.35);
    const to = ctx.eye.clone().add(ctx.aim.clone().multiplyScalar(0.6)).setY(ctx.eye.y - 0.25);
    ctx.effects.tracer(bot.muzzle(), to);
    return ctx.now;
  }

  /** Back to full health (a new round). */
  heal(): void {
    this.hp = 100;
  }

  update(ctx: Ctx, dt: number): void {
    this.tint.update(ctx, dt);
  }

  get accuracy(): number {
    return this.shots ? this.hits / this.shots : 0;
  }

  score(): number {
    return this.kills * 100 + this.headKills * 50 - this.deaths * 300;
  }

  lines(): [string, string][] {
    const out: [string, string][] = [
      ['Kills', String(this.kills)],
      ['Headshot kills', `${this.headKills} (${pct(this.kills ? this.headKills / this.kills : 0)})`],
      ['Accuracy', pct(this.accuracy)],
      ['Time to kill', this.ttk.length ? ms(mean(this.ttk)) : '–'],
    ];
    if (this.shootBack) out.push(['Deaths', String(this.deaths)]);
    return out;
  }

  dispose(): void {
    this.tint.dispose();
  }
}

/** HUD text: health when bots shoot back. */
export const hpLabel = (c: Combat): string => (c.shootBack ? `HP ${c.hp}` : '');
