// Shared task helpers: placing targets by angle, and click measurements in the coach's units.
import * as THREE from 'three';

import { direction } from '@/features/range/engine/range';
import type { ClickStats } from '@/lib/types';

/** The coach's offsets are in pixels of a 600 px tall view; at 103 degrees wide (16:9) that view is 70.5 degrees tall. */
export const PX_PER_DEG = 600 / 70.5;
/** No hits: score as if each target took this long. */
export const NO_TIME_MS = 1600;

export const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export const stdev = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};

/** A point `dist` metres from the eye, at yaw/pitch degrees. */
export function spot(eye: THREE.Vector3, yaw: number, pitch: number, dist: number): THREE.Vector3 {
  return eye.clone().addScaledVector(direction(yaw, pitch), dist);
}

/** Yaw/pitch degrees of a direction. */
export function angles(dir: THREE.Vector3): { yaw: number; pitch: number } {
  const d = dir.clone().normalize();
  return { yaw: THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z)), pitch: THREE.MathUtils.radToDeg(Math.asin(d.y)) };
}

export const between = (rand: () => number, lo: number, hi: number) => lo + rand() * (hi - lo);

/** Hits, misses, time per target and over/undershoots for flick-style tasks. */
export class Clicks {
  hits = 0;
  shots = 0;
  over = 0;
  under = 0;
  times: number[] = [];

  /** `from` = crosshair angles when the target appeared, `to` = target angles, `shot` = where the shot went. */
  miss(from: { yaw: number; pitch: number }, to: { yaw: number; pitch: number }, shot: { yaw: number; pitch: number }): void {
    this.shots++;
    const dx = to.yaw - from.yaw;
    const dy = to.pitch - from.pitch;
    const len = Math.hypot(dx, dy) || 1;
    const along = ((shot.yaw - from.yaw) * dx + (shot.pitch - from.pitch) * dy) / len;
    if (along > len) this.over++;
    else this.under++;
  }

  hit(seconds: number): void {
    this.shots++;
    this.hits++;
    this.times.push(seconds * 1000);
  }

  get accuracy(): number {
    return this.shots ? this.hits / this.shots : 0;
  }

  stats(): ClickStats {
    return { acc: this.accuracy, t: mean(this.times) || NO_TIME_MS, sd: stdev(this.times), over: this.over, under: this.under, hits: this.hits, shots: this.shots };
  }
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const ms = (x: number) => `${Math.round(x)} ms`;
