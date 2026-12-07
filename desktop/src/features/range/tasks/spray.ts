// Spray control: empty whole magazines into a ball, pulling down against the gun's real recoil.
import { pct, spot } from '@/features/range/tasks/measure';
import type { Ctx, Result, ShotEvent, Task } from '@/features/range/tasks/task';

const DIST = 12;
const RADIUS = 0.55;

export class SprayTask implements Task {
  readonly seconds = 60;
  private hits = 0;
  private shots = 0;
  /** Hits and shots per tenth of the magazine: where in the spray the bullets go wide. */
  private byStage = Array.from({ length: 5 }, () => ({ hits: 0, shots: 0 }));
  private inMag = 0;

  constructor(private readonly magazine: number) {}

  start(ctx: Ctx): void {
    ctx.targets.spawn(spot(ctx.eye, 0, 0, DIST), RADIUS, 0, { color: 0xff5a5f });
  }

  update(): boolean {
    return true;
  }

  shot(_ctx: Ctx, e: ShotEvent): void {
    const hit = e.hits.length > 0;
    this.shots++;
    if (hit) this.hits++;
    const stage = this.byStage[Math.min(4, Math.floor((this.inMag / Math.max(1, this.magazine)) * 5))];
    stage.shots++;
    if (hit) stage.hits++;
    this.inMag = (this.inMag + 1) % Math.max(1, this.magazine);
  }

  score(): number {
    return this.hits * 10;
  }

  result(): Result {
    const acc = this.shots ? this.hits / this.shots : 0;
    const parts = ['Start', 'Early', 'Middle', 'Late', 'End'];
    return {
      score: this.score(), accuracy: this.shots ? acc : null,
      lines: [['Bullets on target', `${this.hits} of ${this.shots}`], ['Accuracy', pct(acc)],
        ...this.byStage.map((s, i): [string, string] => [`${parts[i]} of the spray`, s.shots ? pct(s.hits / s.shots) : '–'])],
      raw: {},
    };
  }
}
