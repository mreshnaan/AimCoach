// The full assessment: one part per coach skill, back to back, with a short pause between parts.
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';
import type { RawDrills } from '@/lib/types';

const PAUSE = 1.5;

export interface Part { name: string; task: Task }

export class Assessment implements Task {
  readonly seconds: number;
  private i = 0;
  private startAt = PAUSE;
  private started = false;
  private results: Result[] = [];

  constructor(private readonly parts: Part[]) {
    // the parts end themselves; this is only an upper bound
    this.seconds = parts.reduce((s, p) => s + p.task.seconds + PAUSE, PAUSE);
  }

  private local(ctx: Ctx): Ctx {
    return { ...ctx, now: ctx.now - this.startAt };
  }

  private get part(): Part | undefined {
    return this.parts[this.i];
  }

  start(): void {}

  update(ctx: Ctx, dt: number): boolean {
    const part = this.part;
    if (!part) return false;
    if (!this.started) {
      if (ctx.now < this.startAt) return true;
      this.started = true;
      part.task.start(this.local(ctx));
    }
    const c = this.local(ctx);
    if (!part.task.update(c, dt) || c.now >= part.task.seconds) {
      this.results.push(part.task.result());
      part.task.dispose?.(c);
      ctx.targets.clear();
      this.i++;
      this.started = false;
      this.startAt = ctx.now + PAUSE;
    }
    return this.i < this.parts.length;
  }

  shot(ctx: Ctx, e: ShotEvent): void {
    if (this.started) this.part?.task.shot(this.local(ctx), e);
  }

  score(): number {
    return this.results.reduce((s, r) => s + r.score, 0) + (this.started ? this.part?.task.score() ?? 0 : 0);
  }

  label(): string {
    const p = this.part;
    return p ? `${this.i + 1}/${this.parts.length} ${p.name}${this.started ? '' : ' – get ready'}` : '';
  }

  dispose(ctx: Ctx): void {
    this.part?.task.dispose?.(ctx);
  }

  result(): Result {
    const raw: RawDrills = Object.assign({}, ...this.results.map((r) => r.raw));
    return {
      score: this.score(), accuracy: null,
      lines: this.results.flatMap((r, i) => [[this.parts[i].name, String(r.score)] as [string, string], ...r.lines.slice(0, 2)]),
      raw,
    };
  }
}
