// Where a trigger pull's bullets go: each pellet flies until a wall or cover stops it. Bots don't stop bullets
// (openvaim lets shots pass through bodies), but each bot is hit at most once per pellet, on the first of its
// parts along the line. Plain targets (balls) stop the pellet. Damage comes from the gun's table.
import * as THREE from 'three';

import { damageAt, zoneOf, type DamageTable } from '@/features/range/engine/damage';
import type { Targets } from '@/features/range/engine/targets';
import type { ShotHit } from '@/features/range/tasks/task';

export interface PelletPath {
  /** Where the pellet ended: the last thing it hit or the wall. */
  end: THREE.Vector3 | null;
  /** The wall or cover face it hit, for a bullet mark. */
  wall: { point: THREE.Vector3; normal: THREE.Vector3 } | null;
  /** The first bot it hit (its owner id), or 0. */
  bot: number;
}

export interface TraceOptions {
  /** How far it flies, metres. */
  max?: number;
  /** A bot (owner id) it passes without hitting. */
  skip?: number;
  /** Stops at the first bot (the Bucky's slug). */
  stopAtBot?: boolean;
}

export class Bullets {
  private ray = new THREE.Raycaster();

  constructor(private readonly targets: Targets) {}

  /**
   * Traces one pellet from `eye` along `dir` (unit), adding what it hits to `hits` (by target id, pellets summed).
   * `solid`: walls and cover.
   */
  trace(eye: THREE.Vector3, dir: THREE.Vector3, solid: THREE.Object3D[], damage: DamageTable, hits: Map<number, ShotHit>, opts: TraceOptions = {}): PelletPath {
    const max = opts.max ?? Infinity;
    this.ray.set(eye, dir);
    this.ray.far = max;
    const block = this.ray.intersectObjects(solid, false)[0];
    const limit = block?.distance ?? max;
    const bots = new Set<number>();
    let end: THREE.Vector3 | null = null;
    let bot = 0;
    for (const { target, distance } of this.targets.along(eye, dir, limit)) {
      if (target.owner && (bots.has(target.owner) || target.owner === opts.skip)) continue;
      const point = eye.clone().addScaledVector(dir, distance);
      const amount = target.owner ? damageAt(damage, zoneOf(target.tag), distance) : 0;
      const h = hits.get(target.id);
      if (h) {
        h.damage += amount;
        h.pellets++;
      } else hits.set(target.id, { target, point, distance, damage: amount, pellets: 1 });
      end = point;
      bot ||= target.owner;
      if (!target.owner || opts.stopAtBot) return { end, wall: null, bot };
      bots.add(target.owner);
    }
    if (!block?.face) return { end, wall: null, bot };
    const normal = block.face.normal.clone().transformDirection(block.object.matrixWorld);
    return { end: block.point, wall: { point: block.point, normal }, bot };
  }
}
