// Drill settings and the live state of one drill phase.
import type { DrillId } from '@/lib/types';

export type Mode = DrillId | 'full';

export const PHASES: Record<DrillId, { label: string; seconds?: number; count?: number; tip: string }> = {
  flick: { label: 'Flick', seconds: 20, tip: 'Click each target as fast as you can. Accuracy matters more than speed.' },
  precision: { label: 'Precision', seconds: 20, tip: 'Small targets close together. Make small, controlled corrections.' },
  tracking: { label: 'Tracking', seconds: 20, tip: 'Keep your crosshair on the moving target. No clicking needed.' },
  peek: { label: 'Peek', count: 8, tip: 'Enemies peek from the wall edges. Rest your crosshair at head height on an edge, then click the head.' },
};

/** The full assessment runs every drill in this order. */
export const FULL: DrillId[] = ['flick', 'precision', 'tracking', 'peek'];
export const PEEK_COUNT = 8;
export const PEEK_VISIBLE_MS = 1100;
/** Crosshair offsets are normalised to a 600 px tall range. */
export const REF_HEIGHT = 600;

export interface Point { x: number; y: number }

/** The range: its size, the pointer and the random source (injectable for tests). */
export interface Arena {
  W: number;
  H: number;
  mouse: Point;
  rand: () => number;
}

/** A click target; `sx, sy` is where the pointer was when it appeared (for over/undershoot). */
export interface Target { x: number; y: number; r: number; born: number; sx: number; sy: number }
export interface Mover { x: number; y: number; r: number; vx: number; turnAt: number }
export interface Flash { x: number; y: number; head: boolean; t: number }

export interface Phase {
  k: DrillId;
  t0: number;
  last: number;
  hits: number;
  shots: number;
  times: number[];
  over: number;
  under: number;
  on: number;
  total: number;
  peeks: number;
  head: number;
  body: number;
  rts: number[];
  offs: number[];
  target: Target | null;
  mover: Mover | null;
  state: 'wait' | 'show';
  at: number;
  side: 0 | 1;
  shown: number;
  flash: Flash | null;
}

export const minDim = (a: Arena) => Math.min(a.W, a.H);

export function newPhase(k: DrillId, now: number): Phase {
  return {
    k, t0: now, last: now, hits: 0, shots: 0, times: [], over: 0, under: 0, on: 0, total: 0, peeks: 0, head: 0,
    body: 0, rts: [], offs: [], target: null, mover: null, state: 'wait', at: now + 1200, side: 0, shown: 0, flash: null,
  };
}
