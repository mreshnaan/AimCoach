import * as THREE from 'three';

import { Bullets } from '@/features/range/engine/bullets';
import { RIFLE_DAMAGE, TAG } from '@/features/range/engine/damage';
import { traceShot } from '@/features/range/engine/shots';
import { Targets } from '@/features/range/engine/targets';

const eye = new THREE.Vector3(0, 0, 0);
const straight = (n: number) => Array.from({ length: n }, () => ({ pitch: 0, yaw: 0 }));

function setup() {
  const targets = new Targets(new THREE.Scene());
  return { targets, bullets: new Bullets(targets) };
}

describe('bucky alt-fire', () => {
  it('the slug hits the first bot for 20 and the pellets burst past it', () => {
    const { targets, bullets } = setup();
    const near = targets.spawn(new THREE.Vector3(0, 0, -4), 0.3, 0, { owner: 1, tag: TAG.body });
    const far = targets.spawn(new THREE.Vector3(0, 0, -12), 0.3, 0, { owner: 2, tag: TAG.head });
    const t = traceShot(bullets, { pellets: straight(6), progress: 0, alt: true }, eye, 0, 0, [], RIFLE_DAMAGE);
    const byId = new Map(t.hits.map((h) => [h.target.id, h]));
    expect(byId.get(near.id)).toMatchObject({ damage: 20, pellets: 1 });
    expect(byId.get(far.id)).toMatchObject({ damage: 5 * 160, pellets: 5 });
    // the pellets start where the slug stopped
    expect(t.paths[1].from!.z).toBeCloseTo(-3.7);
  });

  it('with nothing in range the burst starts at 7.5 m; the head takes double from the slug', () => {
    const { targets, bullets } = setup();
    const head = targets.spawn(new THREE.Vector3(0, 0, -6), 0.3, 0, { owner: 1, tag: TAG.head });
    const t = traceShot(bullets, { pellets: straight(1), progress: 0, alt: true }, eye, 0, 0, [], RIFLE_DAMAGE);
    expect(t.hits[0]).toMatchObject({ target: head, damage: 40 });

    const empty = setup();
    const miss = traceShot(empty.bullets, { pellets: straight(2), progress: 0, alt: true }, eye, 0, 0, [], RIFLE_DAMAGE);
    expect(miss.paths[1].from!.z).toBeCloseTo(-7.5);
  });
});
