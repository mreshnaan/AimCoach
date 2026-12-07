// The 3D range: room, mouse look, gun, targets and a task, run every frame.
import * as THREE from 'three';

import { Sounds } from '@/features/range/engine/audio';
import { setOutlineViewport } from '@/features/range/engine/bot';
import { Effects } from '@/features/range/engine/effects';
import { Look } from '@/features/range/engine/look';
import { buildRoom, EYE_HEIGHT, makeRenderer, verticalFov, type Backdrop, type Room } from '@/features/range/engine/scene';
import { Targets, type Target } from '@/features/range/engine/targets';
import { Viewmodel } from '@/features/range/engine/viewmodel';
import { Weapon } from '@/features/range/engine/weapon';
import type { Gun, Pack } from '@/features/range/engine/weapons';
import type { Ctx, Result, Task } from '@/features/range/tasks/task';
import { api } from '@/lib/api';

export const H_FOV = 103;

export interface Hud {
  left: number;
  score: number;
  ammo: number;
  magazine: number;
  reloading: boolean;
  scoped: boolean;
  label: string;
  /** Trigger pulls this run, and pulls that hit. */
  shots: number;
  hits: number;
}

const D2R = Math.PI / 180;

/** Unit vector for yaw/pitch in degrees (yaw right, pitch up; 0,0 = -Z). */
export function direction(yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  const cp = Math.cos(pitch * D2R);
  return out.set(Math.sin(yaw * D2R) * cp, Math.sin(pitch * D2R), -Math.cos(yaw * D2R) * cp);
}

export class Range {
  readonly look: Look;
  private renderer: THREE.WebGLRenderer;
  private room: Room;
  private camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  private targets: Targets;
  private effects: Effects;
  private view = new Viewmodel();
  private sounds: Sounds;
  private ray = new THREE.Raycaster();
  private gun!: Gun;
  private weapon!: Weapon;
  private task: Task | null = null;
  private ctx: Ctx;
  private frame = 0;
  private last = 0;
  private held = false;
  private ads = false;
  private adsBlend = 0;
  private elapsed = 0;
  private hudAt = 0;
  private paused = false;
  /** Trigger pulls this run, and pulls that hit something. */
  private shots = 0;
  private hits = 0;

  constructor(canvas: HTMLCanvasElement, pack: Pack, sens: number, backdrop: Backdrop, private readonly onHud: (h: Hud) => void,
    private readonly onDone: (r: Result) => void, private readonly rand: () => number = Math.random) {
    this.renderer = makeRenderer(canvas);
    this.room = buildRoom(backdrop, pack.range.sky);
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.rotation.order = 'YXZ';
    this.targets = new Targets(this.room.scene, this.room.targetColor);
    this.effects = new Effects(this.room.scene);
    this.sounds = new Sounds(pack.hitSounds, pack.range.spawnSound);
    this.targets.onSpawn = () => this.sounds.spawn();
    const sprite = pack.range.headshots.find((f) => f.includes('classic')) ?? pack.range.headshots[0];
    if (sprite) void api.weaponPackFile(`range/${sprite}`).then((b) => this.effects.setHeadshotSprite(b)).catch(() => undefined);
    this.look = new Look(sens);
    this.ctx = { scene: this.room.scene, targets: this.targets, effects: this.effects, eye: this.camera.position, aim: new THREE.Vector3(0, 0, -1), now: 0, firing: false, rand, cover: [] };
    this.setGun(pack.guns[0]);
    this.resize();
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  setGun(gun: Gun): void {
    this.gun = gun;
    this.weapon = new Weapon(gun, this.rand);
    this.sounds.preloadGun(gun.id);
    void this.view.setGun(gun);
  }

  get gunId(): string {
    return this.gun.id;
  }

  run(task: Task): void {
    this.targets.clear();
    this.effects.clear();
    this.look.reset();
    this.setGun(this.gun);
    this.task = task;
    this.elapsed = 0;
    this.ctx.now = 0;
    this.shots = 0;
    this.hits = 0;
    this.paused = false;
    this.ctx.cover.length = 0;
    task.start(this.ctx);
  }

  stop(): void {
    this.task?.dispose?.(this.ctx);
    this.task = null;
    this.held = false;
    this.targets.clear();
  }

  /** Freezes the run (time, targets, gun) while the pause menu is open. */
  pause(on: boolean): void {
    this.paused = on;
    this.held = false;
    this.ads = false;
  }

  resize(): void {
    const c = this.renderer.domElement;
    const w = c.clientWidth || 1;
    const h = c.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.view.resize(w / h);
    const buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    setOutlineViewport(buf.x, buf.y);
  }

  mouseMove(dx: number, dy: number): void {
    this.look.move(dx, dy);
  }

  trigger(down: boolean): void {
    this.held = down && !this.paused;
    if (this.held && !this.gun.auto) this.fire();
  }

  aimDown(down: boolean): void {
    this.ads = down && Boolean(this.gun.stability.ads?.levels.length);
  }

  reload(): void {
    this.weapon.reload(this.elapsed);
  }

  private zoom(): number {
    const level = this.gun.stability.ads?.levels[0];
    return level ? 1 + (level.zoomMultiplier - 1) * this.adsBlend : 1;
  }

  private fire(): void {
    if (!this.task) return;
    const shot = this.weapon.fire(this.elapsed);
    if (!shot) {
      if (this.weapon.ammo === 0) this.weapon.reload(this.elapsed);
      return;
    }
    this.view.shoot();
    this.sounds.shot(this.gun.id);
    const hits = new Map<number, { target: Target; point: THREE.Vector3 }>();
    let first: THREE.Vector3 | null = null;
    const solid = [...this.room.walls, ...this.ctx.cover];
    for (const p of shot.pellets) {
      const dir = direction(this.look.yaw + p.yaw, this.look.pitch + p.pitch);
      first ??= dir.clone();
      this.ray.set(this.camera.position, dir);
      const wall = this.ray.intersectObjects(solid, false)[0];
      const hit = this.targets.hit(this.camera.position, dir);
      // a target counts only in front of the nearest wall or cover
      if (hit && (!wall || hit.distance < wall.distance)) {
        const point = this.camera.position.clone().addScaledVector(dir, hit.distance);
        if (!hits.has(hit.target.id)) hits.set(hit.target.id, { target: hit.target, point });
        this.effects.tracer(this.muzzle(), point);
        continue;
      }
      if (wall?.face) {
        this.effects.mark(wall.point, wall.face.normal.clone().transformDirection(wall.object.matrixWorld));
        this.effects.tracer(this.muzzle(), wall.point);
      }
    }
    for (const h of hits.values()) {
      const head = h.target.tag === 1;
      if (head) this.effects.headshot(h.point, 0.6);
      else this.effects.burst(h.point, 0.08, 0xffffff);
      this.sounds.hit(head);
    }
    this.shots++;
    if (hits.size) this.hits++;
    this.task.shot(this.ctx, { hits: [...hits.values()], dir: first! });
    if (this.weapon.ammo === 0) this.weapon.reload(this.elapsed);
  }

  /** Roughly where the barrel is, for tracers. */
  private muzzle(): THREE.Vector3 {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.camera.quaternion);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    return this.camera.position.clone().addScaledVector(right, 0.12 * (1 - this.adsBlend)).addScaledVector(down, 0.1).addScaledVector(fwd, 0.5);
  }

  private tick = (t: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    // paused: the clock stops, the scene still draws
    const step = this.paused ? 0 : dt;
    this.elapsed += step;
    const w = this.weapon;
    w.update(this.elapsed, step);
    const transition = this.gun.stability.ads?.transitionSeconds || 0.15;
    const wantAds = this.ads && !w.reloading(this.elapsed) && !w.zoomLocked(this.elapsed);
    this.adsBlend = Math.max(0, Math.min(1, this.adsBlend + (wantAds ? dt : -dt) / transition));
    w.zoom = this.adsBlend > 0.5 ? 1 : 0;
    const zoom = this.zoom();
    this.look.zoomScale = 1 / zoom;
    // held auto fire, and the rest of a burst
    if (this.task && !this.paused && ((this.held && this.gun.auto) || w.bursting)) while (w.ready(this.elapsed)) this.fire();

    // the view (and the crosshair with it) follows the recoil; bullets go where the gun points
    const cam = w.camera();
    this.camera.rotation.set((this.look.pitch + cam.pitch) * D2R, -(this.look.yaw + cam.yaw) * D2R, 0);
    direction(this.look.yaw + cam.yaw, this.look.pitch + cam.pitch, this.ctx.aim);
    const hFov = 2 * Math.atan(Math.tan((H_FOV * D2R) / 2) / zoom) / D2R;
    this.camera.fov = verticalFov(hFov, this.camera.aspect);
    this.camera.updateProjectionMatrix();

    if (this.task && !this.paused) {
      this.ctx.now = this.elapsed;
      this.ctx.firing = this.held;
      this.targets.step(step);
      const going = this.task.update(this.ctx, step);
      if (!going || this.ctx.now >= this.task.seconds) {
        const result = this.task.result();
        this.stop();
        this.onDone(result);
      }
    }
    this.effects.update(dt);
    const scoped = zoom >= 2.4;
    this.view.update(dt, this.adsBlend, scoped, w.reloading(this.elapsed));
    this.renderer.render(this.room.scene, this.camera);
    this.view.render(this.renderer);

    if (t - this.hudAt > 100) {
      this.hudAt = t;
      this.onHud({
        left: this.task ? Math.max(0, this.task.seconds - this.elapsed) : 0, score: this.task?.score() ?? 0,
        ammo: w.ammo, magazine: this.gun.stability.magazineSize, reloading: w.reloading(this.elapsed), scoped, label: this.task?.label?.() ?? '', shots: this.shots, hits: this.hits,
      });
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.targets.dispose();
    this.sounds.close();
    this.renderer.dispose();
  }
}
