// Ball targets: spawn, move, hit-test with rays.
import * as THREE from 'three';

export interface Target {
  id: number;
  mesh: THREE.Mesh;
  radius: number;
  /** Metres per second; zero for still targets. */
  velocity: THREE.Vector3;
  /** Seconds since spawn (for reaction timing). */
  spawnedAt: number;
  /** Free slot for the task (lane, hits left...); for bot parts the body zone. */
  tag: number;
  /** Bot parts share their bot's owner id (bullets pass through a bot, once); 0 = a plain target that stops bullets. */
  owner: number;
}

/** Distance along the ray to a sphere, or null when it misses. `dir` must be unit length. */
export function raySphere(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, r: number): number | null {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

/** Angle between the ray and the sphere's centre, degrees (how far off the shot was). */
export function offAngle(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3): number {
  const to = center.clone().sub(origin).normalize();
  return THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, to.dot(dir)))));
}

/** The pack's target red, readable on light and dark backdrops. */
const COLORS = { ball: 0xff4655, hot: 0xff5a5f };

export class Targets {
  readonly list: Target[] = [];
  private next = 1;
  private geo = new THREE.SphereGeometry(1, 32, 20);
  private mats = new Map<number, THREE.Material>();
  /** Called for every new target (the spawn sound). */
  onSpawn: (() => void) | null = null;

  /** `ball`: the default ball colour (it depends on the backdrop). */
  constructor(private readonly scene: THREE.Scene, private readonly ball: number = COLORS.ball) {}

  private material(color: number): THREE.Material {
    let m = this.mats.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05, emissive: color, emissiveIntensity: 0.25 });
      this.mats.set(color, m);
    }
    return m;
  }

  spawn(pos: THREE.Vector3, radius: number, now: number, opts: { velocity?: THREE.Vector3; color?: number; tag?: number; hidden?: boolean; owner?: number } = {}): Target {
    const mesh = new THREE.Mesh(this.geo, this.material(opts.color ?? this.ball));
    mesh.position.copy(pos);
    mesh.scale.setScalar(radius);
    // hidden: hit-tested but not drawn (part of a larger shape)
    mesh.visible = !opts.hidden;
    this.scene.add(mesh);
    const t: Target = { id: this.next++, mesh, radius, velocity: opts.velocity ?? new THREE.Vector3(), spawnedAt: now, tag: opts.tag ?? 0, owner: opts.owner ?? 0 };
    this.list.push(t);
    this.onSpawn?.();
    return t;
  }

  remove(t: Target): void {
    const i = this.list.indexOf(t);
    if (i >= 0) this.list.splice(i, 1);
    this.scene.remove(t.mesh);
  }

  clear(): void {
    for (const t of [...this.list]) this.remove(t);
  }

  /** Moves targets by their velocity. */
  step(dt: number): void {
    for (const t of this.list) t.mesh.position.addScaledVector(t.velocity, dt);
  }

  /** The nearest target the ray hits. */
  hit(origin: THREE.Vector3, dir: THREE.Vector3): { target: Target; distance: number } | null {
    let best: { target: Target; distance: number } | null = null;
    for (const target of this.list) {
      const d = raySphere(origin, dir, target.mesh.position, target.radius);
      if (d !== null && (!best || d < best.distance)) best = { target, distance: d };
    }
    return best;
  }

  /** Every target the ray hits closer than `max`, nearest first. */
  along(origin: THREE.Vector3, dir: THREE.Vector3, max = Infinity): { target: Target; distance: number }[] {
    const out: { target: Target; distance: number }[] = [];
    for (const target of this.list) {
      const d = raySphere(origin, dir, target.mesh.position, target.radius);
      if (d !== null && d < max) out.push({ target, distance: d });
    }
    return out.sort((a, b) => a.distance - b.distance);
  }

  setColor(t: Target, color: number): void {
    t.mesh.material = this.material(color);
  }

  dispose(): void {
    this.clear();
    this.geo.dispose();
    for (const m of this.mats.values()) m.dispose();
  }
}

export const TARGET_COLORS = COLORS;
