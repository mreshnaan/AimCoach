// The gun in your hands: drawn in its own scene over the world, with kick, muzzle flash and a reload dip.
import * as THREE from 'three';

import { blockGun, fixedHold, worldGun } from '@/features/range/engine/model';
import { viewGun, type HeldGun } from '@/features/range/engine/viewgun';
import type { Gun } from '@/features/range/engine/weapons';

function holdGun(gun: Gun): Promise<HeldGun> {
  const fallback = () => fixedHold(blockGun());
  if (gun.model === 'view') return viewGun(gun.id).catch(fallback);
  if (gun.model === 'world') return worldGun(gun.id).catch(fallback);
  return Promise.resolve(fallback());
}

const muzzleAt = new THREE.Vector3();

export class Viewmodel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.01, 20);
  /** Kick and reload motion apply here; the held gun sits inside. */
  private holder = new THREE.Group();
  private held: HeldGun | null = null;
  private flash: THREE.Mesh;
  private kickZ = 0;
  private kickPitch = 0;
  private flashLeft = 0;
  private gunId = '';

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 1.7));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.3);
    key.position.set(0.6, 1, 0.8);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9ab6d8, 0.6);
    fill.position.set(-0.8, 0.2, -0.6);
    this.scene.add(fill);
    this.scene.add(this.holder);
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.07, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.flash.visible = false;
    this.scene.add(this.flash);
  }

  async setGun(gun: Gun): Promise<void> {
    this.gunId = gun.id;
    const held = await holdGun(gun);
    if (this.gunId !== gun.id) return;
    if (this.held) this.holder.remove(this.held.object);
    this.held = held;
    this.holder.add(held.object);
    this.camera.fov = held.fov;
    this.camera.updateProjectionMatrix();
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  shoot(): void {
    this.kickZ = 0.03;
    this.kickPitch = 0.045;
    this.flashLeft = 0.04;
    this.flash.rotation.z = Math.random() * Math.PI;
  }

  /** `ads` 0..1, `hidden` while scoped (sniper). */
  update(dt: number, ads: number, hidden: boolean, reloading: boolean): void {
    const k = Math.exp(-dt * 18);
    this.kickZ *= k;
    this.kickPitch *= k;
    this.flashLeft -= dt;
    this.held?.setAds(ads);
    this.holder.visible = !hidden;
    this.holder.position.set(0, reloading ? -0.1 : 0, this.kickZ);
    this.holder.rotation.set(this.kickPitch + (reloading ? -0.45 : 0), 0, reloading ? 0.25 : 0);
    const muzzle = this.held?.muzzle;
    this.flash.visible = !hidden && this.flashLeft > 0 && Boolean(muzzle);
    if (this.flash.visible && muzzle) {
      this.holder.updateMatrixWorld();
      this.flash.position.copy(muzzle.getWorldPosition(muzzleAt));
    }
  }

  render(renderer: THREE.WebGLRenderer): void {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }
}
