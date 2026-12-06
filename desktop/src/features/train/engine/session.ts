// One run on the range: the drills in order, each with an intro, a live phase and its measurements.
// Plain TypeScript; the React component feeds it the pointer, frames and size.
import { clickShot, spawnTarget } from '@/features/train/engine/click';
import { drawBackground, drawCrosshair, drawHud, drawPeek, drawTarget, readColours, type Colours } from '@/features/train/engine/draw';
import { peekGeometry, peekShot, updatePeek } from '@/features/train/engine/peek';
import { FULL, newPhase, PEEK_COUNT, PHASES, type Arena, type Mode, type Phase } from '@/features/train/engine/phases';
import { summarise } from '@/features/train/engine/stats';
import { onMover, startTracking, updateTracking } from '@/features/train/engine/tracking';
import { pct } from '@/lib/format';
import type { DrillId, RawDrills } from '@/lib/types';

/** What the overlay should show; null while a drill is live. */
export type Stage = { kind: 'intro'; drill: DrillId; step: string } | { kind: 'finished'; mode: Mode; raw: RawDrills } | null;

const MAX_FRAME_MS = 50;

export class RangeSession {
  readonly arena: Arena;
  private col: Colours = readColours();
  private run: { mode: Mode; list: DrillId[]; i: number; raw: RawDrills } | null = null;
  private phase: Phase | null = null;

  constructor(private ctx: CanvasRenderingContext2D, private onStage: (s: Stage) => void, rand = Math.random) {
    this.arena = { W: 0, H: 0, mouse: { x: 0, y: 0 }, rand };
  }

  get live(): boolean {
    return this.phase !== null;
  }

  resize(width: number, height: number, dpr: number) {
    const cv = this.ctx.canvas;
    Object.assign(this.arena, { W: width, H: height });
    cv.width = width * dpr;
    cv.height = height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.col = readColours();
    if (!this.phase) this.clear();
  }

  pointer(x: number, y: number) {
    this.arena.mouse.x = x;
    this.arena.mouse.y = y;
  }

  start(mode: Mode) {
    this.phase = null;
    this.run = { mode, list: mode === 'full' ? FULL : [mode], i: -1, raw: {} };
    this.next();
  }

  /** Starts the drill the intro is showing. */
  begin(now = performance.now()) {
    const k = this.run?.list[this.run.i];
    if (!k) return;
    const p = newPhase(k, now);
    if (k === 'tracking') startTracking(p, this.arena, now);
    else if (k !== 'peek') spawnTarget(p, this.arena, now);
    this.phase = p;
    this.onStage(null);
  }

  shoot(now = performance.now()) {
    const p = this.phase;
    if (p?.k === 'flick' || p?.k === 'precision') clickShot(p, this.arena, now);
    else if (p?.k === 'peek') peekShot(p, this.arena, now);
  }

  /** Abandons the run; nothing is reported. */
  stop() {
    this.run = null;
    this.phase = null;
    this.clear();
  }

  /** Advances and draws one animation frame. */
  frame(now: number) {
    const p = this.phase;
    if (!p) return;
    const dt = Math.min(MAX_FRAME_MS, now - p.last);
    const elapsed = (now - p.t0) / 1000;
    p.last = now;
    if (p.k === 'tracking') updateTracking(p, this.arena, now, dt, elapsed);
    const over = p.k === 'peek' ? !updatePeek(p, this.arena, now) : elapsed >= (PHASES[p.k].seconds ?? 0);
    if (over) return this.endPhase(p);
    this.draw(p, elapsed, now);
  }

  private next() {
    const run = this.run!;
    run.i++;
    if (run.i >= run.list.length) {
      this.run = null;
      return this.onStage({ kind: 'finished', mode: run.mode, raw: run.raw });
    }
    const step = run.list.length > 1 ? `${run.i + 1} of ${run.list.length}: ` : '';
    this.onStage({ kind: 'intro', drill: run.list[run.i], step });
  }

  private endPhase(p: Phase) {
    (this.run!.raw as Record<DrillId, unknown>)[p.k] = summarise(p);
    this.phase = null;
    this.clear();
    this.next();
  }

  private clear() {
    drawBackground(this.ctx, this.arena.W, this.arena.H, this.col);
  }

  private draw(p: Phase, elapsed: number, now: number) {
    const { ctx, col, arena: a } = this;
    drawBackground(ctx, a.W, a.H, col);
    if (p.target) drawTarget(ctx, p.target.x, p.target.y, p.target.r, col.red);
    if (p.mover) drawTarget(ctx, p.mover.x, p.mover.y, p.mover.r, onMover(p, a) ? col.teal : col.red);
    if (p.k === 'peek') drawPeek(ctx, a.W, a.H, col, p, p.state === 'show' ? peekGeometry(p, a, now) : null, now);
    const info = p.k === 'tracking' ? `On target ${p.total ? pct(p.on / p.total) : '–'}`
      : p.k === 'peek' ? `Peek ${p.peeks}/${PEEK_COUNT} · head ${p.head}` : `Hits ${p.hits}/${p.shots}`;
    const clock = p.k === 'peek' ? '' : `${Math.max(0, (PHASES[p.k].seconds ?? 0) - elapsed).toFixed(0)} s · `;
    drawHud(ctx, `${PHASES[p.k].label} · ${clock}${info}`, col);
    drawCrosshair(ctx, a.mouse.x, a.mouse.y, col);
  }
}
