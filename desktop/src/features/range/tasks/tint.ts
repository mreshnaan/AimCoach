// A full-view colour wash drawn over the world (not the gun): white for flashes, red when a bot hits you.
// It is a small sphere around the eye, seen from inside, drawn last without depth.
import * as THREE from 'three';

import type { Ctx } from '@/features/range/tasks/task';

let geo: THREE.SphereGeometry | null = null;

export class Tint {
  private mesh: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  private strength = 0;
  private hold = 0;
  private fade = 1;

  constructor(ctx: Ctx) {
    this.mesh = new THREE.Mesh((geo ??= new THREE.SphereGeometry(0.4, 16, 12)), this.mat);
    this.mesh.renderOrder = 999;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    ctx.scene.add(this.mesh);
  }

  /** Washes the view with `color`: full `strength` for `hold` seconds, then fading out over `fade` seconds. */
  pulse(color: number, strength: number, hold: number, fade: number): void {
    // a stronger wash isn't cut short by a weaker one
    if (strength < this.strength * 0.8) return;
    this.mat.color.setHex(color);
    this.strength = strength;
    this.hold = hold;
    this.fade = fade;
  }

  /** How strong the wash is now, 0..1 (a flash above ~0.6 blinds). */
  get level(): number {
    return this.strength;
  }

  update(ctx: Ctx, dt: number): void {
    this.mesh.position.copy(ctx.eye);
    if (this.hold > 0) this.hold -= dt;
    else this.strength = Math.max(0, this.strength - dt / this.fade);
    this.mat.opacity = this.strength;
    this.mesh.visible = this.strength > 0.01;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mat.dispose();
  }
}
