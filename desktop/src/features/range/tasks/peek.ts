// Peek: a plain humanoid bot steps out from behind a pillar; measures reaction time, headshots and crosshair height.
import * as THREE from 'three';

import { EYE_HEIGHT } from '@/features/range/engine/scene';
import type { Target } from '@/features/range/engine/targets';
import { angles, mean, ms, pct, PX_PER_DEG } from '@/features/range/tasks/measure';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

const DIST = 14;
const PILLAR_X = 3.2;
const HEAD_R = 0.13;
const SLIDE = 0.11;
const VISIBLE = 1.1;
/** The bot colour, body radius and height, and where its hidden body hit spheres sit. */
const BOT_COLOR = 0xff4655;
const BODY_R = 0.22;
const BODY_TOP = 1.42;
const BODY_HITS = [0.25, 0.62, 0.98, 1.26];
/** Tag on head targets (the engine plays the headshot sound for these). */
export const HEAD = 1;

export class PeekTask implements Task {
  readonly seconds = 120;
  private pillars: THREE.Mesh[] = [];
  private parts: Target[] = [];
  private figure: THREE.Mesh | null = null;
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
    const mat = new THREE.MeshStandardMaterial({ color: 0x59606d, roughness: 0.8 });
    for (const x of [-PILLAR_X, PILLAR_X]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 1.2), mat);
      p.position.set(x + Math.sign(x) * 1, 2, -DIST + 0.8);
      ctx.scene.add(p);
      this.pillars.push(p);
    }
  }

  private headPos(): THREE.Vector3 | null {
    return this.parts[0]?.mesh.position ?? null;
  }

  private show(ctx: Ctx): void {
    this.side = ctx.rand() < 0.5 ? -1 : 1;
    const x = this.side * PILLAR_X + this.side * 0.4;
    const vx = -this.side * (0.9 / SLIDE);
    const v = new THREE.Vector3(vx, 0, 0);
    const z = -DIST;
    // a plain humanoid (the game's non-model bot body): head ball + body capsule; the body is hit-tested with
    // hidden spheres along the capsule
    this.parts = [
      ctx.targets.spawn(new THREE.Vector3(x, EYE_HEIGHT, z), HEAD_R, ctx.now, { velocity: v.clone(), color: BOT_COLOR, tag: HEAD }),
      ...BODY_HITS.map((y) => ctx.targets.spawn(new THREE.Vector3(x, y, z), BODY_R, ctx.now, { velocity: v.clone(), hidden: true })),
    ];
    this.figure ??= new THREE.Mesh(new THREE.CapsuleGeometry(BODY_R, BODY_TOP - 2 * BODY_R, 6, 16),
      new THREE.MeshStandardMaterial({ color: BOT_COLOR, roughness: 0.6 }));
    this.figure.position.set(x, BODY_TOP / 2, z);
    ctx.scene.add(this.figure);
    this.shownAt = ctx.now;
    this.peeks++;
    // + = crosshair below the head when the enemy appears (the coach's sign)
    const head = angles(new THREE.Vector3(0, EYE_HEIGHT, z).sub(ctx.eye));
    this.offs.push((head.pitch - angles(ctx.aim).pitch) * PX_PER_DEG);
  }

  private hide(ctx: Ctx): void {
    for (const p of this.parts) ctx.targets.remove(p);
    this.figure?.removeFromParent();
    this.parts = [];
    this.shownAt = -1;
    this.showAt = ctx.now + 0.9 + ctx.rand() * 1.4;
  }

  update(ctx: Ctx): boolean {
    if (this.shownAt < 0) {
      if (ctx.now < this.showAt) return true;
      if (this.peeks >= this.count) return false;
      this.show(ctx);
      return true;
    }
    const age = ctx.now - this.shownAt;
    if (age >= SLIDE) for (const p of this.parts) p.velocity.set(0, 0, 0);
    if (this.figure && this.parts[0]) this.figure.position.x = this.parts[0].mesh.position.x;
    if (age > VISIBLE) this.hide(ctx);
    return true;
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    if (this.shownAt < 0) return;
    this.shots++;
    const hit = e.hits.find((h) => h.target.tag === HEAD) ?? e.hits[0];
    if (!hit || !this.parts.includes(hit.target)) return;
    if (hit.target.tag === HEAD) this.head++;
    else this.body++;
    this.rts.push((ctx.now - this.shownAt) * 1000);
    if (this.headPos()) ctx.effects.burst(this.headPos()!, 0.2, hit.target.tag === HEAD ? 0xffffff : 0xffb0b0);
    this.hide(ctx);
  }

  score(): number {
    return this.head * 150 + this.body * 60;
  }

  dispose(): void {
    for (const p of this.pillars) p.removeFromParent();
    this.pillars = [];
    this.figure?.removeFromParent();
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
