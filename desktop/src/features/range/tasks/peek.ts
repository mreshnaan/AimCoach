// Peek: a training bot steps out from behind a pillar; measures reaction time, headshots and crosshair height.
import * as THREE from 'three';

import { angles, mean, ms, pct, PX_PER_DEG } from '@/features/range/tasks/measure';
import { BotActor, HEAD } from '@/features/range/tasks/botActor';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

export { HEAD };

const DIST = 14;
const PILLAR_X = 3.2;
/** The bot steps this far out, in this many seconds, and stays this long. */
const STEP = 0.9;
const SLIDE = 0.11;
const VISIBLE = 1.1;

export class PeekTask implements Task {
  readonly seconds = 120;
  private pillars: THREE.Mesh[] = [];
  private bot: BotActor | null = null;
  private fromX = 0;
  private showAt = 1.2;
  private shownAt = -1;
  private side = 1;
  peeks = 0;
  head = 0;
  body = 0;
  shots = 0;
  rts: number[] = [];
  offs: number[] = [];

  constructor(private readonly count: number) {}

  start(ctx: Ctx): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a414b, roughness: 0.85 });
    const geo = new THREE.BoxGeometry(2, 4, 1.2);
    for (const x of [-PILLAR_X, PILLAR_X]) {
      const p = new THREE.Mesh(geo, mat);
      p.position.set(x + Math.sign(x) * 1, 2, -DIST + 0.8);
      ctx.scene.add(p);
      this.pillars.push(p);
    }
  }

  private show(ctx: Ctx): void {
    this.side = ctx.rand() < 0.5 ? -1 : 1;
    this.fromX = this.side * (PILLAR_X + 0.45);
    this.bot = new BotActor(ctx, new THREE.Vector3(this.fromX, 0, -DIST));
    this.shownAt = ctx.now;
    this.peeks++;
    // + = crosshair below the head when the bot appears (the coach's sign)
    const head = angles(new THREE.Vector3(0, this.bot.head.y, -DIST).sub(ctx.eye));
    this.offs.push((head.pitch - angles(ctx.aim).pitch) * PX_PER_DEG);
  }

  private hide(ctx: Ctx): void {
    this.bot?.remove(ctx);
    this.bot = null;
    this.shownAt = -1;
    this.showAt = ctx.now + 0.9 + ctx.rand() * 1.4;
  }

  update(ctx: Ctx, dt: number): boolean {
    if (!this.bot) {
      if (ctx.now < this.showAt) return true;
      if (this.peeks >= this.count) return false;
      this.show(ctx);
      return true;
    }
    const age = ctx.now - this.shownAt;
    this.bot.moveTo(ctx, this.fromX - this.side * STEP * Math.min(1, age / SLIDE), dt);
    if (age > VISIBLE) this.hide(ctx);
    return true;
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    const bot = this.bot;
    if (!bot) return;
    this.shots++;
    const hit = e.hits.find((h) => h.target.tag === HEAD) ?? e.hits[0];
    if (!hit || !bot.owns(hit.target)) return;
    if (hit.target.tag === HEAD) this.head++;
    else this.body++;
    this.rts.push((ctx.now - this.shownAt) * 1000);
    this.hide(ctx);
  }

  score(): number {
    return this.head * 150 + this.body * 60;
  }

  dispose(ctx: Ctx): void {
    for (const p of this.pillars) p.removeFromParent();
    this.pillars = [];
    if (this.bot) this.hide(ctx);
  }

  stats() {
    const rt = mean(this.rts) || 900;
    return { rt, head: this.head / (this.peeks || 1), offN: mean(this.offs), offAbs: mean(this.offs.map(Math.abs)), hits: this.head + this.body, peeks: this.peeks };
  }

  result(): Result {
    const s = this.stats();
    return {
      score: this.score(), accuracy: this.shots ? s.hits / this.shots : null,
      lines: [['Reaction', ms(s.rt)], ['Headshots', `${this.head} of ${this.peeks}`], ['Body hits', String(this.body)],
        ['Crosshair height', `${Math.abs(s.offN / PX_PER_DEG).toFixed(1)}° ${s.offN >= 0 ? 'below' : 'above'} the head`], ['Hit rate', pct(s.hits / (s.peeks || 1))]],
      raw: { peek: s },
    };
  }
}
