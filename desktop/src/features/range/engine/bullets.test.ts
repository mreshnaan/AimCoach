import * as THREE from 'three';

import { Bullets } from '@/features/range/engine/bullets';
import { RIFLE_DAMAGE, TAG } from '@/features/range/engine/damage';
import { Targets } from '@/features/range/engine/targets';
import type { ShotHit } from '@/features/range/tasks/task';

const eye = new THREE.Vector3(0, 0, 0);
const ahead = new THREE.Vector3(0, 0, -1);

function setup() {
  const scene = new THREE.Scene();
  const targets = new Targets(scene);
  return { scene, targets, bullets: new Bullets(targets) };
}

describe('bullets', () => {
  it('pass through a bot (once per bot) and hit the one behind it', () => {
    const { targets, bullets } = setup();
    const front = [targets.spawn(new THREE.Vector3(0, 0, -5), 0.2, 0, { owner: 1, tag: TAG.body }), targets.spawn(new THREE.Vector3(0, 0, -5.1), 0.2, 0, { owner: 1, tag: TAG.body })];
    const back = targets.spawn(new THREE.Vector3(0, 0, -9), 0.2, 0, { owner: 2, tag: TAG.head });
    const hits = new Map<number, ShotHit>();
    bullets.trace(eye, ahead, [], RIFLE_DAMAGE, hits);
    expect([...hits.values()].map((h) => h.target)).toEqual([front[0], back]);
    expect(hits.get(back.id)!.damage).toBe(160);
    expect(hits.get(front[0].id)!.damage).toBe(40);
  });

  it('stop at a ball and at cover', () => {
    const { scene, targets, bullets } = setup();
    targets.spawn(new THREE.Vector3(0, 0, -5), 0.3, 0);
    const behind = targets.spawn(new THREE.Vector3(0, 0, -8), 0.3, 0);
    const hits = new Map<number, ShotHit>();
    bullets.trace(eye, ahead, [], RIFLE_DAMAGE, hits);
    expect(hits.has(behind.id)).toBe(false);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.5), new THREE.MeshBasicMaterial());
    wall.position.set(0, 0, -3);
    scene.add(wall);
    wall.updateMatrixWorld();
    const blocked = new Map<number, ShotHit>();
    const path = bullets.trace(eye, ahead, [wall], RIFLE_DAMAGE, blocked);
    expect(blocked.size).toBe(0);
    expect(path.wall?.point.z).toBeCloseTo(-2.75);
  });

  it('every pellet on a target adds its damage', () => {
    const { targets, bullets } = setup();
    const bot = targets.spawn(new THREE.Vector3(0, 0, -5), 0.4, 0, { owner: 3, tag: TAG.legs });
    const hits = new Map<number, ShotHit>();
    for (let i = 0; i < 3; i++) bullets.trace(eye, ahead, [], RIFLE_DAMAGE, hits);
    expect(hits.get(bot.id)).toMatchObject({ pellets: 3, damage: 3 * 34 });
  });
});
