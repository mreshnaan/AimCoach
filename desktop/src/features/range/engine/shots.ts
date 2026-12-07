// Where a trigger pull's bullets go, pellet by pellet. A normal shot: every pellet from the eye. The Bucky's
// alt-fire (as openvaim does it): a slug flies up to 7.5 m and stops at the first bot or wall (20 damage, double
// to the head, three quarters to the legs); the other pellets burst from where it stopped, around its line,
// passing the bot the slug hit.
import * as THREE from 'three';

import type { Bullets, PelletPath } from '@/features/range/engine/bullets';
import type { DamageTable } from '@/features/range/engine/damage';
import type { Shot } from '@/features/range/engine/weapon';
import type { ShotHit } from '@/features/range/tasks/task';

const D2R = Math.PI / 180;
const SLUG_RANGE = 7.5;
const SLUG: DamageTable = [{ startMeters: 0, endMeters: SLUG_RANGE, head: 40, body: 20, legs: 15 }];

/** Unit vector for yaw/pitch in degrees (yaw right, pitch up; 0,0 = -Z). */
export function direction(yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  const cp = Math.cos(pitch * D2R);
  return out.set(Math.sin(yaw * D2R) * cp, Math.sin(pitch * D2R), -Math.cos(yaw * D2R) * cp);
}

export interface Traced {
  hits: ShotHit[];
  /** Direction of the first pellet. */
  dir: THREE.Vector3;
  /** Each pellet: where it started (null = the gun) and where it went. */
  paths: (PelletPath & { from: THREE.Vector3 | null })[];
}

/** Traces a shot fired from `eye` with the crosshair at `yaw`/`pitch`. `solid`: walls and cover. */
export function traceShot(bullets: Bullets, shot: Shot, eye: THREE.Vector3, yaw: number, pitch: number, solid: THREE.Object3D[], damage: DamageTable): Traced {
  const hits = new Map<number, ShotHit>();
  const paths: Traced['paths'] = [];
  const [first, ...rest] = shot.pellets;
  const dir = direction(yaw + first.yaw, pitch + first.pitch);
  if (!shot.alt) {
    for (const p of shot.pellets) paths.push({ ...bullets.trace(eye, direction(yaw + p.yaw, pitch + p.pitch), solid, damage, hits), from: null });
    return { hits: [...hits.values()], dir, paths };
  }
  const slug = bullets.trace(eye, dir, solid, SLUG, hits, { max: SLUG_RANGE, stopAtBot: true });
  paths.push({ ...slug, from: null });
  // the burst starts where the slug stopped (just short of a wall), else at its range
  const reach = slug.end ? eye.distanceTo(slug.end) - (slug.wall ? 0.02 : 0) : SLUG_RANGE;
  const from = eye.clone().addScaledVector(dir, Math.max(0, reach));
  for (const p of rest) {
    const d = direction(yaw + first.yaw + p.yaw, pitch + first.pitch + p.pitch);
    paths.push({ ...bullets.trace(from, d, solid, damage, hits, { skip: slug.bot }), from });
  }
  return { hits: [...hits.values()], dir, paths };
}
