// Inaccuracy from moving, as openvaim does it: each gun has a curve per movement state (by share of top speed);
// the error eases toward that value (rising fast, settling over its decay), plus a short spike after landing.
// It also decides the movement state the recoil tables use (walk, run, air, crouch), with a little hysteresis
// so a run that just ended still counts as running for a moment.
import { AIR, CROUCH, RUN, topSpeed, WALK, type Movement } from '@/features/range/engine/move/physics';
import { at, type Keys } from '@/features/range/engine/recoil/keys';

interface DecaySpec { curve: Keys; add: number; inc: number }
interface ErrorTable { move: Keys[]; decay: DecaySpec; tag: Keys[]; tagMin: number; land: Keys }

/** A gun's movement inaccuracy table (from the weapon pack). */
export interface MoveErrorTable extends ErrorTable {
  walkDelay: number;
  runTrigger: number;
  /** Separate table while scoped (snipers), or null. */
  zoomed: ErrorTable | null;
}

interface Decay { cur: number; dsv: number; dst: number }

/** What the player is doing this tick. */
export interface MoveInput {
  speed: number;
  airborne: boolean;
  crouchHeld: boolean;
  crouchAmount: number;
  /** Seconds since the landing (and its speed), or -1. */
  sinceLand: number;
  landSpeed: number;
}

const curveOr0 = (c: Keys | undefined, x: number) => (c && c.length ? at(c, x, 0) : 0);

/** Eases a decaying value toward `target`: drops at the decay rate, climbs by `inc` per second. */
function settle(d: Decay, spec: DecaySpec, target: number, stability: number, now: number): void {
  if (now < d.dst) d.dst = now;
  if (target < d.dsv) {
    const rate = at(spec.curve, stability) * d.cur + spec.add;
    const k = d.dsv > 0 ? (Math.max(0, now - d.dst) * rate) / d.dsv : 1;
    const v = k >= 1 ? 0 : k > 0 ? d.dsv - k * d.dsv : d.dsv;
    if (v > target) {
      d.cur = d.dsv = v;
      d.dst = now;
      return;
    }
  }
  d.cur = d.dsv = Math.min(d.cur + Math.max(0, now - d.dst) * spec.inc, target);
  d.dst = now;
}

/** Error from a landing: the land curve over time, scaled by the air curve at the landing speed. */
function landError(t: ErrorTable, since: number, speed: number): number {
  const land = t.land;
  if (land.length === 0 || !(since >= 0) || since > land[land.length - 1][0]) return 0;
  return at(land, since) * curveOr0(t.move[AIR], speed * 100);
}

export class Inaccuracy {
  /** Current inaccuracy, degrees (added to the gun's error). */
  deg = 0;
  /** Movement state for the recoil tables. */
  state = WALK;
  private lastRun = -1;
  private runStart = -1;
  private hip: Decay = { cur: 0, dsv: 0, dst: 0 };
  private zoomed: Decay = { cur: 0, dsv: 0, dst: 0 };

  constructor(private readonly k: Movement, private readonly t: MoveErrorTable | null, private readonly gunSpeed: number) {}

  private rawState(m: MoveInput): number {
    if (m.airborne) return AIR;
    if (m.crouchHeld && m.crouchAmount >= 1) return CROUCH;
    return m.speed <= topSpeed(this.k, WALK, this.gunSpeed) + 0.01 ? WALK : RUN;
  }

  /** Share of the state's top speed. */
  private ratio(state: number, speed: number): number {
    const top = topSpeed(this.k, state === AIR || state === CROUCH ? state : RUN, this.gunSpeed);
    return top > 0 && speed < top ? Math.max(0, speed / top) : 1;
  }

  /** One tick. `stability`: the spray progress (hip and scoped); `aiming`: scoped in. */
  update(m: MoveInput, now: number, stability: number, stabilityZoomed: number, aiming: boolean): void {
    const raw = this.rawState(m);
    let state = raw;
    // a run that just stopped still counts as a run for a moment
    if (raw === WALK && this.lastRun >= 0 && this.runStart >= 0 && now - this.lastRun <= (this.t?.walkDelay ?? 0) && this.lastRun - this.runStart > (this.t?.runTrigger ?? 0)) state = RUN;
    if (raw === RUN) this.lastRun = now;
    if (state !== RUN) this.runStart = now;
    this.state = state;
    const t = this.t;
    if (!t) {
      this.deg = 0;
      return;
    }
    const share = this.ratio(state, m.speed);
    settle(this.hip, t.decay, curveOr0(t.move[state], share), stability, now);
    const hip = this.hip.cur + landError(t, m.sinceLand, m.landSpeed);
    let zoomed = 0;
    if (t.zoomed) {
      settle(this.zoomed, t.zoomed.decay, curveOr0(t.zoomed.move[state], share), stabilityZoomed, now);
      zoomed = this.zoomed.cur + landError(t.zoomed, m.sinceLand, m.landSpeed);
    }
    this.deg = aiming && t.zoomed ? zoomed : hip;
  }

  /** How long after a landing its error can last (to stop tracking the landing). */
  get landWindow(): number {
    const last = (k: Keys | undefined) => (k && k.length ? k[k.length - 1][0] : 0);
    return Math.max(last(this.t?.land), last(this.t?.zoomed?.land));
  }
}
