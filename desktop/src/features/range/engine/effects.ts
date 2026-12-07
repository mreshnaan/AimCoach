// Shot feedback: tracers, bullet marks on walls, hit bursts.
import * as THREE from 'three';

interface Fx { obj: THREE.Object3D; life: number; age: number; fade: THREE.Material & { opacity: number } }

const MARKS = 60;

export class Effects {
  private live: Fx[] = [];
  private marks: THREE.Mesh[] = [];
  private markGeo = new THREE.CircleGeometry(0.035, 10);
  private markMat = new THREE.MeshBasicMaterial({ color: 0x111317, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  private burstGeo = new THREE.SphereGeometry(1, 12, 8);

  private headshotMat: THREE.SpriteMaterial | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  /** Uses a headshot burst sprite from the pack (an image file's bytes). */
  async setHeadshotSprite(bytes: ArrayBuffer): Promise<void> {
    const img = await createImageBitmap(new Blob([bytes]));
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.headshotMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  }

  /** Headshot burst: the pack's sprite, else a white flash. */
  headshot(at: THREE.Vector3, size: number): void {
    if (!this.headshotMat) return this.burst(at, size * 0.4, 0xffffff);
    const mat = this.headshotMat.clone();
    const s = new THREE.Sprite(mat);
    s.position.copy(at);
    s.scale.setScalar(size);
    s.userData.grow = size * 1.5;
    this.add(s, mat, 0.25);
  }

  private add(obj: THREE.Object3D, fade: Fx['fade'], life: number): void {
    this.scene.add(obj);
    this.live.push({ obj, fade, life, age: 0 });
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe7a8, transparent: true, opacity: 0.55 });
    this.add(new THREE.Line(geo, mat), mat, 0.06);
  }

  /** A bullet mark on a wall at `point`, facing `normal`. */
  mark(point: THREE.Vector3, normal: THREE.Vector3): void {
    const m = new THREE.Mesh(this.markGeo, this.markMat);
    m.position.copy(point).addScaledVector(normal, 0.005);
    m.lookAt(point.clone().add(normal));
    this.scene.add(m);
    this.marks.push(m);
    if (this.marks.length > MARKS) this.scene.remove(this.marks.shift()!);
  }

  burst(at: THREE.Vector3, radius: number, color: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false });
    const m = new THREE.Mesh(this.burstGeo, mat);
    m.position.copy(at);
    m.scale.setScalar(radius);
    m.userData.grow = radius * 6;
    this.add(m, mat, 0.18);
  }

  update(dt: number): void {
    for (const fx of this.live) {
      fx.age += dt;
      const k = Math.max(0, 1 - fx.age / fx.life);
      fx.fade.opacity = k * (fx.obj instanceof THREE.Line ? 0.55 : fx.obj instanceof THREE.Sprite ? 1 : 0.7);
      if (fx.obj.userData.grow) fx.obj.scale.addScalar(fx.obj.userData.grow * dt);
    }
    for (const fx of this.live.filter((f) => f.age >= f.life)) {
      this.scene.remove(fx.obj);
      fx.fade.dispose();
      if (fx.obj instanceof THREE.Line) fx.obj.geometry.dispose();
    }
    this.live = this.live.filter((f) => f.age < f.life);
  }

  clear(): void {
    for (const fx of this.live) this.scene.remove(fx.obj);
    for (const m of this.marks) this.scene.remove(m);
    this.live = [];
    this.marks = [];
  }
}
