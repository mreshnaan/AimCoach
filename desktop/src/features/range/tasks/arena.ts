// Cover for bot drills: boxes and pillars that block sight and bullets. Geometry and materials are shared;
// each piece is registered in ctx.cover so the range stops bullets at it.
import * as THREE from 'three';

import { between } from '@/features/range/tasks/measure';
import type { Ctx } from '@/features/range/tasks/task';

const MAT = {
  box: new THREE.MeshStandardMaterial({ color: 0x3a414b, roughness: 0.85 }),
  pillar: new THREE.MeshStandardMaterial({ color: 0x343a43, roughness: 0.8 }),
  ledge: new THREE.MeshStandardMaterial({ color: 0x4a525e, roughness: 0.75 }),
};
const boxGeo = new Map<string, THREE.BoxGeometry>();
let pillarGeo: THREE.CylinderGeometry | null = null;

function sharedBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w}x${h}x${d}`;
  let g = boxGeo.get(key);
  if (!g) boxGeo.set(key, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
}

export class Cover {
  private pieces: THREE.Mesh[] = [];

  private add(ctx: Ctx, mesh: THREE.Mesh): THREE.Mesh {
    ctx.scene.add(mesh);
    ctx.cover.push(mesh);
    this.pieces.push(mesh);
    return mesh;
  }

  /** A box standing on the floor (or on `y`), centred at x, z. */
  box(ctx: Ctx, x: number, z: number, w: number, h: number, d = 1.2, y = 0, kind: 'box' | 'ledge' = 'box'): THREE.Mesh {
    const m = new THREE.Mesh(sharedBox(w, h, d), MAT[kind]);
    m.position.set(x, y + h / 2, z);
    return this.add(ctx, m);
  }

  /** A round pillar, 6 m tall. */
  pillar(ctx: Ctx, x: number, z: number): THREE.Mesh {
    const m = new THREE.Mesh((pillarGeo ??= new THREE.CylinderGeometry(0.7, 0.7, 6, 28)), MAT.pillar);
    m.position.set(x, 3, z);
    return this.add(ctx, m);
  }

  dispose(ctx: Ctx): void {
    for (const p of this.pieces) {
      p.removeFromParent();
      const i = ctx.cover.indexOf(p);
      if (i >= 0) ctx.cover.splice(i, 1);
    }
    this.pieces = [];
  }
}

/** A place a bot hides: behind a wall piece, coming out to `side`, standing at floor height `y`. */
export interface Spot {
  /** Hidden position (behind the cover). */
  x: number;
  z: number;
  y: number;
  /** +1: comes out to the right (as the player sees it), -1: to the left. */
  side: number;
  /** Where the cover's edge is, x. */
  edge: number;
}

const WALL_W = 2.4;
const WALL_H = 3.2;

/**
 * Builds `count` hiding spots spread across the view, `dist` metres away: each a wall piece (some on a raised
 * ledge) that a bot steps out from. Spots don't overlap.
 */
export function buildSpots(ctx: Ctx, cover: Cover, count: number, dist: [number, number], spread = 42): Spot[] {
  const spots: Spot[] = [];
  const taken: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < 40; tries++) {
      // even columns across the spread, jittered, so the spots fill the view
      const yaw = THREE.MathUtils.degToRad(-spread + (2 * spread * (i + between(ctx.rand, 0.2, 0.8))) / count);
      const d = between(ctx.rand, ...dist);
      x = Math.sin(yaw) * d;
      z = -Math.cos(yaw) * d;
      if (!taken.some((p) => Math.hypot(p.x - x, p.z - z) < WALL_W + 1.6)) break;
    }
    taken.push({ x, z });
    const raised = ctx.rand() < 0.25 && -z > 11;
    const y = raised ? 1.1 : 0;
    if (raised) cover.box(ctx, x, z - 0.9, WALL_W + 3, y, 3.4, 0, 'ledge');
    cover.box(ctx, x, z, WALL_W, WALL_H, 0.5, y);
    // bots come out on the side facing the middle, sometimes the other one
    const side = (x > 0 ? -1 : 1) * (ctx.rand() < 0.75 ? 1 : -1);
    spots.push({ x: x + side * 0.4, z: z - 0.7, y, side, edge: x + (side * WALL_W) / 2 });
  }
  return spots;
}
