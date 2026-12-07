// Where each bullet lands inside the error cone, as the game does it: a random angle around the aim, and a
// distance of radius^power × the cone (power < 1 pushes bullets outward, 0.5 is an even spread over the disc).
// Shotgun pellets are spaced out: each one is the best of a few random tries, the one farthest from the rest.

/** A bullet's offset from the aim, degrees (up and right positive). */
export interface Offset { pitch: number; yaw: number }

/** One bullet's random roll: angle and radius, both 0..1. */
export interface Roll { angle: number; radius: number }

/** The offset a roll gives inside a cone of `err` degrees. */
export function offset(roll: Roll, err: number, power: number): Offset {
  if (err <= 0) return { pitch: 0, yaw: 0 };
  const a = roll.angle * Math.PI * 2;
  const r = Math.pow(roll.radius, power) * err;
  return { pitch: r * Math.sin(a), yaw: r * Math.cos(a) };
}

/** A point on the unit sphere for a roll (for spacing pellets apart). */
function point(roll: Roll, power: number): [number, number, number] {
  const a = roll.angle * Math.PI * 2;
  const r = (Math.pow(roll.radius, power) * Math.PI) / 180;
  const s = Math.sin(r);
  return [Math.cos(r), s * Math.cos(a), s * Math.sin(a)];
}

/** Rolls for `count` pellets, each the best of `retries` + 1 tries at keeping away from the others. */
export function spacedRolls(count: number, retries: number, power: number, rand: () => number): Roll[] {
  const rolls: Roll[] = [];
  const points: [number, number, number][] = [];
  const gap = (p: [number, number, number]) => {
    let best = Infinity;
    for (const q of points) best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
    return points.length ? best : 0;
  };
  for (let i = 0; i < count; i++) {
    let roll = { angle: rand(), radius: rand() };
    let p = point(roll, power);
    let far = gap(p);
    for (let k = 0; k < retries; k++) {
      const next = { angle: rand(), radius: rand() };
      const q = point(next, power);
      const d = gap(q);
      if (d > far) {
        roll = next;
        p = q;
        far = d;
      }
    }
    rolls.push(roll);
    points.push(p);
  }
  return rolls;
}
