import * as THREE from 'three';

import { Inaccuracy, type MoveErrorTable } from '@/features/range/engine/move/inaccuracy';
import { AIR, RUN, topSpeed, WALK, type Movement } from '@/features/range/engine/move/physics';
import { NO_KEYS, Player, type MoveKeys } from '@/features/range/engine/move/player';
import { TICK } from '@/features/range/engine/tick';

// Made-up tuning in the shape of the pack's table (not the game's numbers).
const tune = (accel: number, friction: number, maxSpeed: number) => ({ accel, friction, frictionMin: friction, braking: 1, maxSpeed });
const K: Movement = {
  base: { accel: 40, friction: 5, frictionMin: 8, braking: 30, maxSpeed: 6 },
  state: [tune(0.5, 1, 0.5), tune(1, 1, 1), tune(4, 0, 1.1), tune(0.5, 1.5, 0.3)],
  aboveMaxDecay: 13,
  crouchSeconds: 0.25,
  jump: {
    launch: 7, gravity: 20, crouchHop: 0.95, speedLimit: 0.75, angleThresholdDeg: 45, counterSteerMult: 0.5, counterSteerStartDeg: 150,
    airControl: 0.5, airBoostMult: 2, airBoostThreshold: 0.25, minFallForSlow: 0.05,
    landSlow: { duration: 0.5, intensity: [[0, 0, 'Linear', 0, 0], [1, 1, 'Linear', 0, 0]], curve: [[0, 0.5, 'Linear', 0, 0], [1, 1, 'Linear', 0, 0]] },
  },
};
const BOUNDS = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };

function run(p: Player, keys: Partial<MoveKeys>, seconds: number, solid: THREE.Object3D[] = [], yaw = 0, from = 0): number {
  const k = { ...NO_KEYS, ...keys };
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i++) p.step(k, yaw, 1, 1, solid, (from + i) * TICK, TICK);
  return from + ticks;
}

function block(x: number, z: number, w: number, h: number, d: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  m.position.set(x, h / 2, z);
  m.updateMatrixWorld();
  return m;
}

describe('movement', () => {
  it('runs up to top speed, walks slower, and stops when the keys are let go', () => {
    const p = new Player(K, BOUNDS);
    run(p, { forward: 1 }, 1);
    expect(p.speed).toBeCloseTo(topSpeed(K, RUN, 1), 2);
    expect(p.pos.z).toBeLessThan(-3);
    run(p, {}, 1);
    expect(p.speed).toBe(0);
    run(p, { forward: 1, walk: true }, 1);
    expect(p.speed).toBeCloseTo(topSpeed(K, WALK, 1), 2);
  });

  it('moves the way you look: yaw 90 makes W go right', () => {
    const p = new Player(K, BOUNDS);
    run(p, { forward: 1 }, 0.5, [], 90);
    expect(p.pos.x).toBeGreaterThan(1);
    expect(Math.abs(p.pos.z)).toBeLessThan(1e-9);
  });

  it('jumps, falls back down and is slowed for a moment by the landing', () => {
    const p = new Player(K, BOUNDS);
    let t = run(p, { forward: 1 }, 1);
    t = run(p, { forward: 1, jump: true }, TICK, [], 0, t);
    expect(p.grounded).toBe(false);
    t = run(p, { forward: 1 }, 0.25, [], 0, t);
    expect(p.pos.y).toBeGreaterThan(0.5);
    t = run(p, { forward: 1 }, 0.5, [], 0, t);
    expect(p.grounded).toBe(true);
    expect(p.pos.y).toBe(0);
    expect(p.input(NO_KEYS).sinceLand).toBeGreaterThanOrEqual(0);
  });

  it('stops at cover and can stand on top of it', () => {
    const p = new Player(K, BOUNDS);
    const wall = block(0, -3, 4, 1, 1);
    run(p, { forward: 1 }, 2, [wall]);
    expect(p.pos.z).toBeCloseTo(-2.5 + 0.42, 5);
    // jump onto it
    const t = run(p, { forward: 1, jump: true }, TICK, [wall]);
    run(p, {}, 1, [wall], 0, run(p, { forward: 1 }, 0.45, [wall], 0, t));
    expect(p.pos.y).toBe(1);
    expect(p.grounded).toBe(true);
  });

  it('keeps inside the room', () => {
    const p = new Player(K, { minX: -2, maxX: 2, minZ: -2, maxZ: 2 });
    run(p, { forward: 1, right: 1 }, 3);
    expect(p.pos.x).toBeCloseTo(2 - 0.42);
    expect(p.pos.z).toBeCloseTo(-2 + 0.42);
  });
});

const TABLE: MoveErrorTable = {
  move: [[[0, 0, 'Linear', 0, 0], [1, 2, 'Linear', 0, 0]], [[0, 4, 'Linear', 0, 0], [1, 6, 'Linear', 0, 0]], [[0, 10, 'Linear', 0, 0]], [[0, 0, 'Linear', 0, 0], [1, 1, 'Linear', 0, 0]]],
  decay: { curve: [[0, 20, 'Linear', 0, 0]], add: 4, inc: 1e6 },
  tag: [], tagMin: 0, land: [[0, 0.5, 'Linear', 0, 0], [0.2, 0, 'Linear', 0, 0]],
  walkDelay: 0.04, runTrigger: 0.04, zoomed: null,
};

describe('movement error', () => {
  const still = { speed: 0, airborne: false, crouchHeld: false, crouchAmount: 0, sinceLand: -1, landSpeed: 0 };

  it('jumps up while running and settles once you stop', () => {
    const e = new Inaccuracy(K, TABLE, 1);
    const top = topSpeed(K, RUN, 1);
    e.update(still, 0, 0, 0, false);
    for (let t = TICK; t < 0.2; t += TICK) e.update({ ...still, speed: top }, t, 0, 0, false);
    expect(e.state).toBe(RUN);
    expect(e.deg).toBeCloseTo(6);
    let t = 0.2;
    for (; t < 0.21; t += TICK) e.update(still, t, 0, 0, false);
    // a run that just stopped still counts as running for a moment
    expect(e.state).toBe(RUN);
    for (; t < 2; t += TICK) e.update(still, t, 0, 0, false);
    expect(e.state).toBe(WALK);
    expect(e.deg).toBe(0);
  });

  it('is large in the air', () => {
    const e = new Inaccuracy(K, TABLE, 1);
    e.update({ ...still, airborne: true, speed: 3 }, 0.1, 0, 0, false);
    expect(e.state).toBe(AIR);
    expect(e.deg).toBe(10);
  });

  it('is zero without a table', () => {
    const e = new Inaccuracy(K, null, 1);
    e.update({ ...still, speed: 6 }, 0.1, 0, 0, false);
    expect(e.deg).toBe(0);
  });
});
