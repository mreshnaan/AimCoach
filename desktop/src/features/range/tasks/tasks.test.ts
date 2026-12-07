import * as THREE from 'three';

import { Effects } from '@/features/range/engine/effects';
import { Targets } from '@/features/range/engine/targets';
import { Assessment } from '@/features/range/tasks/assessment';
import { ClickTask } from '@/features/range/tasks/click';
import { coachTask, TASKS } from '@/features/range/tasks/index';
import type { Ctx } from '@/features/range/tasks/task';
import { TrackTask } from '@/features/range/tasks/track';

function context(): Ctx {
  const scene = new THREE.Scene();
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return { scene, targets: new Targets(scene), effects: new Effects(scene), eye: new THREE.Vector3(0, 1.6, 0), aim: new THREE.Vector3(0, 0, -1), now: 0, firing: false, rand };
}

const at = (ctx: Ctx, p: THREE.Vector3) => p.clone().sub(ctx.eye).normalize();

describe('range tasks', () => {
  it('flick: hits respawn the ball, misses count, results feed the coach', () => {
    const ctx = context();
    const task = coachTask('flick') as ClickTask;
    task.start(ctx);
    expect(ctx.targets.list).toHaveLength(1);
    const ball = ctx.targets.list[0];
    ctx.now = 0.4;
    task.shot(ctx, { hits: [{ target: ball, point: ball.mesh.position.clone() }], dir: at(ctx, ball.mesh.position) });
    expect(ctx.targets.list).toHaveLength(1);
    expect(ctx.targets.list[0]).not.toBe(ball);
    task.shot(ctx, { hits: [], dir: new THREE.Vector3(0, 1, 0) });
    const r = task.result();
    expect(r.raw.flick).toMatchObject({ hits: 1, shots: 2, acc: 0.5, t: 400 });
  });

  it('tracking: time with the crosshair on the ball', () => {
    const ctx = context();
    const task = coachTask('tracking') as TrackTask;
    task.start(ctx);
    for (let i = 0; i < 120; i++) {
      ctx.now += 1 / 60;
      ctx.aim.copy(at(ctx, ctx.targets.list[0].mesh.position));
      task.update(ctx, 1 / 60);
    }
    expect(task.onShare).toBeGreaterThan(0.9);
  });

  it('assessment runs every part and merges the coach measurements', () => {
    const ctx = context();
    const parts = [{ name: 'a', task: coachTask('flick', 1) }, { name: 'b', task: coachTask('tracking', 1) }];
    const a = new Assessment(parts);
    a.start();
    let going = true;
    for (let i = 0; i < 60 * 10 && going; i++) {
      ctx.now += 1 / 60;
      going = a.update(ctx, 1 / 60);
    }
    expect(going).toBe(false);
    expect(Object.keys(a.result().raw).sort()).toEqual(['flick', 'tracking']);
  });

  it('every task builds and starts', () => {
    for (const def of TASKS) {
      const ctx = context();
      const t = def.make({ magazine: 25 });
      t.start(ctx);
      expect(t.update(ctx, 0.016)).toBe(true);
      t.dispose?.(ctx);
    }
  });
});

describe('bot tasks', () => {
  it('bot strafe: a headshot kills, four body hits kill, bots come back', async () => {
    const { BotStrafeTask } = await import('@/features/range/tasks/botStrafe');
    const ctx = context();
    const task = new BotStrafeTask({ seconds: 60, bots: 1, speed: 4, turn: [0.5, 1], width: 5 });
    task.start(ctx);
    const parts = () => ctx.targets.list;
    const head = () => parts().find((t) => t.tag === 1)!;
    const shoot = (t: typeof ctx.targets.list[number]) => task.shot(ctx, { hits: [{ target: t, point: t.mesh.position.clone() }], dir: new THREE.Vector3(0, 0, -1) });
    shoot(head());
    expect(task.score()).toBe(150);
    expect(parts()).toHaveLength(0);
    ctx.now = 1;
    task.update(ctx, 0.016);
    const body = parts().find((t) => t.tag === 0)!;
    for (let i = 0; i < 3; i++) shoot(body);
    expect(parts().length).toBeGreaterThan(0);
    shoot(body);
    expect(task.score()).toBe(250);
    task.dispose(ctx);
  });
});
