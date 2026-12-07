// The 3D range: room, mouse look, movement, gun, targets and a task. The player and the gun run on the 128 Hz
// tick (as openvaim does); the task, effects and drawing run every frame.
import * as THREE from 'three';

import { Sounds } from '@/features/range/engine/audio';
import { setOutlineViewport } from '@/features/range/engine/bot';
import { Effects } from '@/features/range/engine/effects';
import { Look } from '@/features/range/engine/look';
import { Body } from '@/features/range/engine/move/body';
import { buildRoom, makeRenderer, WALL_Z, verticalFov, type Backdrop, type Room } from '@/features/range/engine/scene';
import { Bullets } from '@/features/range/engine/bullets';
import { HEAVY } from '@/features/range/engine/damage';
import { Targets } from '@/features/range/engine/targets';
import { Ticker } from '@/features/range/engine/tick';
import { Viewmodel } from '@/features/range/engine/viewmodel';
import { Weapon } from '@/features/range/engine/weapon';
import type { Gun, Pack } from '@/features/range/engine/weapons';
import type { Ctx, Result, ShotHit, Task } from '@/features/range/tasks/task';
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
  private bullets: Bullets;
  private gun!: Gun;
  private weapon!: Weapon;
  private body: Body;
  private ticker = new Ticker();
  /** A click on a one-shot gun, fired on the next tick. */
  private click = false;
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
    this.body = new Body(pack.rules.movement, pack.rules.eye, { minX: -30, maxX: 30, minZ: WALL_Z, maxZ: 12 });
    this.body.eye(this.camera.position);
    this.camera.rotation.order = 'YXZ';
    this.targets = new Targets(this.room.scene, this.room.targetColor);
    this.effects = new Effects(this.room.scene);
    this.bullets = new Bullets(this.targets);
    this.sounds = new Sounds(pack.hitSounds, pack.range.spawnSound);
    this.targets.onSpawn = () => this.sounds.spawn();
    const sprite = pack.range.headshots.find((f) => f.includes('classic')) ?? pack.range.headshots[0];
    if (sprite) void api.weaponPackFile(`range/${sprite}`).then((b) => this.effects.setHeadshotSprite(b)).catch(() => undefined);
    this.look = new Look(sens);
    this.ctx = { scene: this.room.scene, targets: this.targets, effects: this.effects, eye: this.camera.position, aim: new THREE.Vector3(0, 0, -1), now: 0, firing: false, rand, cover: [], armor: pack.rules.armor?.heavy ?? HEAVY };
    this.setGun(pack.guns[0]);
    this.resize();
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  setGun(gun: Gun): void {
    this.gun = gun;
    this.weapon = new Weapon(gun, this.rand);
    this.body.setGun(gun);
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
    this.body.reset();
    this.body.eye(this.camera.position);
    this.ticker.reset();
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
    this.body.release();
    this.targets.clear();
  }

  /** Freezes the run (time, targets, gun) while the pause menu is open. */
  pause(on: boolean): void {
    this.paused = on;
    this.held = false;
    this.ads = false;
    this.body.release();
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
    if (this.held && !this.gun.auto) this.click = true;
  }

  /** Lets go of every movement key (the window lost focus). */
  releaseKeys(): void {
    this.body.release();
  }

  /** WASD, walk, crouch and jump keys; returns whether the key moves you. */
  moveKey(code: string, down: boolean): boolean {
    return (!down || !this.paused) && this.body.key(code, down);
  }

  aimDown(down: boolean): void {
    this.ads = down && Boolean(this.gun.stability.ads?.levels.length);
  }

  reload(): void {
    this.weapon.reload(this.ticker.tick);
  }

  private zoom(): number {
    const level = this.gun.stability.ads?.levels[0];
    return level ? 1 + (level.zoomMultiplier - 1) * this.adsBlend : 1;
  }

  /** One 128 Hz tick: move, then the gun (its recoil settles, held or burst shots fire). */
  private step = (tick: number): void => {
    const w = this.weapon;
    this.body.tick(tick, this.look.yaw, w.zoom > 0, w.zoom > 0, w, this.ctx.cover);
    this.body.eye(this.camera.position);
    w.update(tick);
    const pull = this.click || (this.held && this.gun.auto) || w.bursting;
    this.click = false;
    if (this.task && pull) this.fire(tick);
  };

  private fire(tick: number): void {
    if (!this.task) return;
    const shot = this.weapon.fire(tick, this.body.error);
    if (!shot) {
      if (this.weapon.ammo === 0) this.weapon.reload(tick);
      return;
    }
    this.view.shoot();
    this.sounds.shot(this.gun.id);
    const hits = new Map<number, ShotHit>();
    let first: THREE.Vector3 | null = null;
    const solid = [...this.room.walls, ...this.ctx.cover];
    for (const p of shot.pellets) {
      const dir = direction(this.look.yaw + p.yaw, this.look.pitch + p.pitch);
      first ??= dir.clone();
      const path = this.bullets.trace(this.camera.position, dir, solid, this.gun.damage, hits);
      if (path.wall) this.effects.mark(path.wall.point, path.wall.normal);
      if (path.end) this.effects.tracer(this.muzzle(), path.end);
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
    if (this.weapon.ammo === 0) this.weapon.reload(tick);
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
    this.ticker.frame(step, this.step);
    const tick = this.ticker.tick;
    const transition = this.gun.stability.ads?.transitionSeconds || 0.15;
    const wantAds = this.ads && !w.reloading(tick) && !w.zoomLocked(tick);
    this.adsBlend = Math.max(0, Math.min(1, this.adsBlend + (wantAds ? dt : -dt) / transition));
    w.zoom = this.adsBlend > 0.5 ? 1 : 0;
    const zoom = this.zoom();
    this.look.zoomScale = 1 / zoom;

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
    this.view.update(dt, this.adsBlend, scoped, w.reloading(tick));
    this.renderer.render(this.room.scene, this.camera);
    this.view.render(this.renderer);

    if (t - this.hudAt > 100) {
      this.hudAt = t;
      this.onHud({
        left: this.task ? Math.max(0, this.task.seconds - this.elapsed) : 0, score: this.task?.score() ?? 0,
        ammo: w.ammo, magazine: this.gun.stability.magazineSize, reloading: w.reloading(tick), scoped, label: this.task?.label?.() ?? '', shots: this.shots, hits: this.hits,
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
