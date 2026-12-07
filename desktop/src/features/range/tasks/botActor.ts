// A training bot in a task: the robot model plus hidden hit spheres (one head, the rest body) that move with it.
import * as THREE from 'three';

import { Bot, BOT_HEAD_Y } from '@/features/range/engine/bot';
import type { Target } from '@/features/range/engine/targets';
import type { Ctx } from '@/features/range/tasks/task';

/** Tag on head hit spheres (the engine plays the headshot sound and burst for these). */
export const HEAD = 1;

/** Hit spheres relative to the bot's feet: [x, y, radius], head first. */
const HITS: [number, number, number][] = [
  [0, BOT_HEAD_Y, 0.14],
  [0, 1.27, 0.21], [0, 1.03, 0.16], [0, 0.88, 0.17],
  [-0.11, 0.62, 0.1], [0.11, 0.62, 0.1], [-0.11, 0.32, 0.09], [0.11, 0.32, 0.09],
];

export class BotActor {
  readonly bot = new Bot();
  readonly hits: Target[];
  hp: number;

  constructor(ctx: Ctx, at: THREE.Vector3, readonly maxHp = 150) {
    this.hp = maxHp;
    this.bot.group.position.copy(at);
    ctx.scene.add(this.bot.group);
    this.hits = HITS.map(([x, y, r], i) =>
      ctx.targets.spawn(new THREE.Vector3(at.x + x, at.y + y, at.z), r, ctx.now, { hidden: true, tag: i === 0 ? HEAD : 0 }));
    this.bot.update(0, ctx.eye);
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

/** Damage per hit, rifle-like: a headshot kills, four body hits kill. */
export const damage = (head: boolean) => (head ? 160 : 40);
