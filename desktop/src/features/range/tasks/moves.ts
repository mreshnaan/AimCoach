// How a bot comes out from cover: a timeline of how far past its hiding place it is, plus jump height and crouch.
// Pure functions, so the timings can be tested.
import { between } from '@/features/range/tasks/measure';

export type Move = 'swing' | 'peek' | 'jiggle' | 'crouch' | 'jump';

/** Distance from the hiding place to the cover edge, metres: past this the bot is in the open. */
export const HIDE = 0.8;

export interface Plan {
  /** [seconds, metres out from the hiding place], times rising, starting and ending at 0. */
  keys: [number, number][];
  crouch: number;
  /** Jump: [start, end] seconds of the airtime and its height; null = no jump. */
  jump: [number, number, number] | null;
  /** Strafe back and forth while out (wide swings), metres. */
  sway: number;
}

export interface Pose {
  off: number;
  y: number;
  crouch: number;
  /** Mostly out of cover (can be seen and shot). */
  open: boolean;
  done: boolean;
}

export interface MoveOpts {
  /** Walk speed, metres per second (wide swings and jumps). */
  speed: number;
  /** Seconds out in the open before going back. */
  hold: number;
}

const SLIDE = 0.11;

/** The timeline for one appearance. */
export function plan(move: Move, o: MoveOpts, rand: () => number): Plan {
  const out = (reach: number, t: number, hold: number, back = t): [number, number][] =>
    [[0, 0], [t, reach], [t + hold, reach], [t + hold + back, 0]];
  switch (move) {
    case 'peek':
      return { keys: out(HIDE + 0.9, SLIDE, o.hold), crouch: 1, jump: null, sway: 0 };
    case 'crouch':
      return { keys: out(HIDE + 0.8, SLIDE * 1.6, o.hold), crouch: 0.66, jump: null, sway: 0 };
    case 'jiggle': {
      // two quick shows (too short to react to), then a real peek
      const r = HIDE + 0.55;
      const keys: [number, number][] = [[0, 0]];
      let t = 0;
      for (let i = 0; i < 2; i++) {
        keys.push([t + 0.09, r], [t + 0.2, r], [t + 0.29, 0], [t + 0.29 + between(rand, 0.15, 0.4), 0]);
        t = keys[keys.length - 1][0];
      }
      keys.push(...out(HIDE + 0.9, SLIDE, o.hold).slice(1).map(([k, v]) => [t + k, v] as [number, number]));
      return { keys, crouch: 1, jump: null, sway: 0 };
    }
    case 'jump': {
      const reach = HIDE + between(rand, 1.4, 2.2);
      const t = reach / (o.speed * 1.2);
      return { keys: out(reach, t, o.hold, reach / o.speed), crouch: 1, jump: [0.05, t + 0.15, 0.55], sway: 0 };
    }
    default: {
      const reach = HIDE + between(rand, 1.8, 3.2);
      const t = reach / o.speed;
      return { keys: out(reach, t, o.hold), crouch: 1, jump: null, sway: 0.7 };
    }
  }
}

/** Where the bot is `t` seconds into its plan. */
export function poseAt(p: Plan, t: number): Pose {
  const keys = p.keys;
  const end = keys[keys.length - 1][0];
  let off = 0;
  for (let i = 1; i < keys.length; i++) {
    const [t0, v0] = keys[i - 1];
    const [t1, v1] = keys[i];
    if (t <= t1) {
      off = t1 > t0 ? v0 + ((v1 - v0) * Math.max(0, t - t0)) / (t1 - t0) : v1;
      // wide swings strafe while out: counter-strafe style, back and forth
      if (p.sway && v0 === v1 && v0 > 0) off -= p.sway * 0.5 * (1 - Math.cos(((t - t0) * Math.PI * 2) / 0.9));
      break;
    }
  }
  let y = 0;
  if (p.jump) {
    const [a, b, h] = p.jump;
    if (t > a && t < b) {
      const u = (t - a) / (b - a);
      y = 4 * h * u * (1 - u);
    }
  }
  return { off, y, crouch: p.crouch, open: off > HIDE - 0.1, done: t >= end };
}

/** A new plan that goes straight back to cover from `off` (the bot saw a miss, or gave up). */
export function retreat(off: number, crouch = 1): Plan {
  return { keys: [[0, off], [Math.max(0.05, off / 6), 0]], crouch, jump: null, sway: 0 };
}
