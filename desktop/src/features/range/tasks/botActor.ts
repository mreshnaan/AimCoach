// A training bot in a task: the robot model plus hidden hit spheres (head, body, legs) that move with it,
// and its health and armour.
import * as THREE from 'three';

import { Bot, BOT_HEAD_Y } from '@/features/range/engine/bot';
import { fresh, hurt, TAG, type Vitals } from '@/features/range/engine/damage';
import type { Target } from '@/features/range/engine/targets';
import type { Ctx } from '@/features/range/tasks/task';

/** Tag on head hit spheres (the engine plays the headshot sound and burst for these). */
export const HEAD = TAG.head;

/** Hit spheres relative to the bot's feet: [x, y, radius, zone], head first. */
const HITS: [number, number, number, number][] = [
  [0, BOT_HEAD_Y, 0.14, TAG.head],
  [0, 1.27, 0.21, TAG.body], [0, 1.03, 0.16, TAG.body], [0, 0.88, 0.17, TAG.body],
  [-0.11, 0.62, 0.1, TAG.legs], [0.11, 0.62, 0.1, TAG.legs], [-0.11, 0.32, 0.09, TAG.legs], [0.11, 0.32, 0.09, TAG.legs],
];

let owners = 0;

export class BotActor {
  readonly bot = new Bot();
  readonly hits: Target[];
  /** 100 health plus the armour bots wear. */
  readonly vitals: Vitals;
  private readonly armor: Ctx['armor'];

  constructor(ctx: Ctx, at: THREE.Vector3) {
    this.armor = ctx.armor;
    this.vitals = fresh(ctx.armor);
    this.bot.group.position.copy(at);
    ctx.scene.add(this.bot.group);
    const owner = ++owners;
    this.hits = HITS.map(([x, y, r, zone]) =>
      ctx.targets.spawn(new THREE.Vector3(at.x + x, at.y + y, at.z), r, ctx.now, { hidden: true, tag: zone, owner }));
    this.bot.update(0, ctx.eye);
  }

  get alive(): boolean {
    return this.vitals.health > 0;
  }

  /** Takes `amount` damage through its armour. */
  hurt(amount: number): void {
    hurt(this.vitals, this.armor, amount);
  }

  get position(): THREE.Vector3 {
    return this.bot.group.position;
  }

  get head(): THREE.Vector3 {
    return this.hits[0].mesh.position;
  }

  owns(t: Target): boolean {
    return this.hits.includes(t);
  }

  /** Moves the bot (and its hit spheres) to x; `y` lifts it (jumps, ledges), `crouch` < 1 squats it. Then animates it. */
  moveTo(ctx: Ctx, x: number, dt: number, y = this.bot.group.position.y, crouch = 1): void {
    const g = this.bot.group;
    g.position.x = x;
    g.position.y = y;
    g.scale.y = crouch;
    this.hits.forEach((h, i) => h.mesh.position.set(x + HITS[i][0], y + HITS[i][1] * crouch, g.position.z));
    this.bot.update(dt, ctx.eye);
  }

  /** Where its rifle muzzle is (for its shots). */
  muzzle(): THREE.Vector3 {
    return this.bot.group.localToWorld(new THREE.Vector3(0.02, 1.17, 0.75));
  }

  remove(ctx: Ctx): void {
    for (const h of this.hits) ctx.targets.remove(h);
    this.bot.group.removeFromParent();
  }
}
