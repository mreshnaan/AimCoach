// The gun in your hands: drawn in its own scene over the world, bottom right, with kick and muzzle flash.
import * as THREE from 'three';

import { blockGun, gunModel } from '@/features/range/engine/model';
import type { Gun } from '@/features/range/engine/weapons';

const REST = new THREE.Vector3(0.16, -0.15, -0.38);
const ADS = new THREE.Vector3(0, -0.075, -0.3);
/** Gun length on screen, metres in the viewmodel scene. */
const LENGTH = 0.62;

export class Viewmodel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.01, 10);
  private holder = new THREE.Group();
  private flash: THREE.Mesh;
  private kickZ = 0;
  private kickPitch = 0;
  private flashLeft = 0;
  private adsBlend = 0;
  private gunId = '';

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x30343c, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(1, 2, 1);
    this.scene.add(key);
    this.scene.add(this.holder);
    this.holder.position.copy(REST);
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.09, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.flash.visible = false;
    this.holder.add(this.flash);
  }

  async setGun(gun: Gun): Promise<void> {
    this.gunId = gun.id;
    const model = gun.model ? await gunModel(gun.id).then((m) => m.clone(), () => blockGun()) : blockGun();
    if (this.gunId !== gun.id) return;
    for (const c of [...this.holder.children]) if (c !== this.flash) this.holder.remove(c);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const s = LENGTH / Math.max(size.z, 1e-3);
    model.scale.setScalar(s);
    const center = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
    model.position.set(-center.x, -center.y, -center.z);
    this.holder.add(model);
    this.flash.position.set(0, (box.max.y - box.min.y) * s * 0.15, -LENGTH / 2 - 0.03);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  shoot(): void {
    this.kickZ = 0.045;
    this.kickPitch = 0.06;
    this.flashLeft = 0.04;
    this.flash.rotation.z = Math.random() * Math.PI;
  }

  /** `ads` 0..1, `hidden` while scoped (sniper). */
  update(dt: number, ads: number, hidden: boolean, reloading: boolean): void {
    const k = Math.exp(-dt * 18);
    this.kickZ *= k;
    this.kickPitch *= k;
    this.flashLeft -= dt;
    this.adsBlend = ads;
    this.flash.visible = this.flashLeft > 0;
    this.holder.visible = !hidden;
    this.holder.position.lerpVectors(REST, ADS, this.adsBlend);
    this.holder.position.z += this.kickZ;
    this.holder.position.y -= reloading ? 0.12 : 0;
    this.holder.rotation.set(this.kickPitch + (reloading ? -0.5 : 0), 0, reloading ? 0.3 : 0);
  }

  render(renderer: THREE.WebGLRenderer): void {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }
}
