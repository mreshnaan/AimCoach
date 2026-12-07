// A task context without a renderer, for tests: a seeded random source and an empty scene.
import * as THREE from 'three';

import { Effects } from '@/features/range/engine/effects';
import { Targets } from '@/features/range/engine/targets';
import type { Ctx } from '@/features/range/tasks/task';

export function testContext(seed = 7): Ctx {
  const scene = new THREE.Scene();
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return { scene, targets: new Targets(scene), effects: new Effects(scene), eye: new THREE.Vector3(0, 1.6, 0), aim: new THREE.Vector3(0, 0, -1), now: 0, firing: false, rand, cover: [] };
}

/** Advances a task `seconds` in 60 Hz steps; stops early when it ends. Returns whether it is still going. */
export function run(task: { update(ctx: Ctx, dt: number): boolean }, ctx: Ctx, seconds: number, each?: () => void): boolean {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    ctx.now += 1 / 60;
    if (!task.update(ctx, 1 / 60)) return false;
    each?.();
  }
  return true;
}

/** A shot that hits `target` (pointed straight at it). */
export const shotAt = (ctx: Ctx, target: Ctx['targets']['list'][number]) => ({
  hits: [{ target, point: target.mesh.position.clone() }],
  dir: target.mesh.position.clone().sub(ctx.eye).normalize(),
});

/** A shot that hits nothing. */
export const miss = () => ({ hits: [], dir: new THREE.Vector3(0, 1, 0) });
