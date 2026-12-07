// What a range task sees and must provide.
import type * as THREE from 'three';

import type { Effects } from '@/features/range/engine/effects';
import type { Target, Targets } from '@/features/range/engine/targets';
import type { RawDrills } from '@/lib/types';

export interface Ctx {
  scene: THREE.Scene;
  targets: Targets;
  effects: Effects;
  /** Eye position. */
  eye: THREE.Vector3;
  /** Where the crosshair points (unit vector). */
  aim: THREE.Vector3;
  /** Seconds since the task started. */
  now: number;
  /** Trigger held. */
  firing: boolean;
  rand: () => number;
  /** Solid scene pieces the task added (boxes, pillars): they stop bullets. */
  cover: THREE.Object3D[];
}

/** One trigger pull: what the bullets hit (a target at most once). */
export interface ShotEvent {
  hits: { target: Target; point: THREE.Vector3 }[];
  /** The first bullet's direction. */
  dir: THREE.Vector3;
}

export interface Result {
  score: number;
  /** 0..1, or null when the task has no shots. */
  accuracy: number | null;
  /** Label and value lines for the result card. */
  lines: [string, string][];
  /** Measurements for the coach, when the task measures a coach skill. */
  raw: RawDrills;
}

export interface Task {
  /** Task length, seconds (count-based tasks end themselves from update). */
  readonly seconds: number;
  start(ctx: Ctx): void;
  /** Returns false to end early. */
  update(ctx: Ctx, dt: number): boolean;
  shot(ctx: Ctx, e: ShotEvent): void;
  /** Live score for the HUD. */
  score(): number;
  result(): Result;
  /** What the HUD shows as the current part (multi-part tasks). */
  label?(): string;
  /** Removes anything the task added to the scene. */
  dispose?(ctx: Ctx): void;
}

export type Category = 'flick' | 'precision' | 'tracking' | 'reaction' | 'scenario' | 'recoil';

export interface TaskDef {
  id: string;
  name: string;
  category: Category;
  blurb: string;
  /** Guns suit the task best; null = player's choice. */
  gun: string | null;
  /** Builds a fresh run for the chosen gun. */
  make: (gun: { magazine: number }) => Task;
}
