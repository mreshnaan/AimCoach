// The simulation runs on openvaim's fixed 128 Hz tick: each frame runs the ticks that are due (at most 8, so a
// stall doesn't spiral), and the rest of the frame time carries over.
export const RATE = 128;
export const TICK = 1 / RATE;
const MAX_PER_FRAME = 8;

export class Ticker {
  /** Ticks run so far. */
  tick = 0;
  private carry = 0;

  reset(): void {
    this.tick = 0;
    this.carry = 0;
  }

  /** Seconds simulated so far. */
  get time(): number {
    return this.tick * TICK;
  }

  /** Runs the ticks due after `dt` seconds; returns how many ran. */
  frame(dt: number, run: (tick: number) => void): number {
    this.carry += dt;
    let n = 0;
    while (this.carry >= TICK - 1e-9 && n < MAX_PER_FRAME) {
      this.carry -= TICK;
      run(this.tick);
      this.tick++;
      n++;
    }
    if (n === MAX_PER_FRAME) this.carry = Math.min(this.carry, TICK);
    return n;
  }
}
