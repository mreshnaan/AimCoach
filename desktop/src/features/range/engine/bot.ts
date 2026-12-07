// A robot-style training bot built from simple shapes (our own design, no outside model): armoured metal body,
// helmet with a glowing visor, rifle held at the ready, and a yellow outline of fixed screen width so it reads at
// any distance. Legs step while it strafes; it always faces the player. Geometry and materials are shared.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Head centre height when standing, metres (eye level). */
export const BOT_HEAD_Y = 1.62;

const outlineUniforms = { viewport: { value: new THREE.Vector2(1920, 1080) }, px: { value: 2.2 }, color: { value: new THREE.Color(0xffd400) } };

/** Inverted hull pushed out along the normal in screen space: a constant-width outline. */
const outlineMat = new THREE.ShaderMaterial({
  uniforms: outlineUniforms,
  side: THREE.BackSide,
  vertexShader: `
    uniform vec2 viewport; uniform float px;
    void main() {
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec2 dir = (projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy;
      float len = length(dir);
      if (len > 0.0) clip.xy += dir / len * (px * 2.0 / viewport) * clip.w;
      gl_Position = clip;
    }`,
  fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }',
});

/** Keeps the outline width in pixels when the view size changes. */
export function setOutlineViewport(width: number, height: number): void {
  outlineUniforms.viewport.value.set(width, height);
}

const MAT = {
  plate: new THREE.MeshStandardMaterial({ color: 0xc3c8cf, roughness: 0.35, metalness: 0.6 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x4b525d, roughness: 0.5, metalness: 0.5 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.45, metalness: 0.6 }),
  visor: new THREE.MeshStandardMaterial({ color: 0x07161d, emissive: 0x38d6ff, emissiveIntensity: 1.6, roughness: 0.15 }),
};

const box = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));
const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);
const ball = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz);

let shapes: ReturnType<typeof buildShapes> | null = null;
function buildShapes() {
  return {
    helmet: box(0.22, 0.25, 0.24, 0.08), visor: box(0.18, 0.055, 0.04, 0.02), antenna: pill(0.01, 0.1), neck: pill(0.045, 0.05),
    chest: box(0.42, 0.3, 0.24, 0.07), core: ball(0.045), waist: pill(0.1, 0.08), hips: box(0.32, 0.14, 0.2, 0.05),
    pad: box(0.16, 0.08, 0.17, 0.035), joint: ball(0.055), arm: pill(0.045, 1), hand: ball(0.045),
    thigh: pill(0.075, 0.28), shin: pill(0.058, 0.28), guard: box(0.1, 0.24, 0.05, 0.02), foot: box(0.11, 0.06, 0.22, 0.025),
    rifle: box(0.06, 0.1, 0.5, 0.015), barrel: pill(0.014, 0.22), mag: box(0.04, 0.12, 0.06, 0.01),
  };
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0, outline = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  if (outline) m.add(new THREE.Mesh(geo, outlineMat));
  return m;
}

const UP = new THREE.Vector3(0, 1, 0);

/** An arm segment (unit-length capsule) stretched between two points. */
function limb(parent: THREE.Object3D, geo: THREE.BufferGeometry, from: THREE.Vector3, to: THREE.Vector3): void {
  const dir = to.clone().sub(from);
  const m = part(parent, geo, MAT.frame, 0, 0);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
  m.scale.set(1, dir.length() / 1.09, 1);
}

interface Leg { hip: THREE.Group; knee: THREE.Group }

export class Bot {
  readonly group = new THREE.Group();
  private legs: Leg[] = [];
  private stride = 0;
  private lastX = 0;

  constructor() {
    const s = (shapes ??= buildShapes());
    const g = this.group;
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // head
    part(g, s.helmet, MAT.plate, 0, BOT_HEAD_Y);
    part(g, s.visor, MAT.visor, 0, BOT_HEAD_Y + 0.015, 0.115, false);
    part(g, s.antenna, MAT.dark, 0.1, BOT_HEAD_Y + 0.16, -0.04);
    part(g, s.neck, MAT.frame, 0, 1.46);
    // torso
    part(g, s.chest, MAT.plate, 0, 1.3);
    part(g, s.core, MAT.visor, 0, 1.3, 0.12, false);
    part(g, s.waist, MAT.frame, 0, 1.08);
    part(g, s.hips, MAT.plate, 0, 0.93);
    // arms holding the rifle at the ready
    for (const [side, elbow, hand] of [[1, v(0.25, 1.1, 0.12), v(0.07, 1.1, 0.24)], [-1, v(-0.2, 1.16, 0.24), v(-0.03, 1.16, 0.44)]] as const) {
      const shoulder = v(side * 0.27, 1.38, 0);
      part(g, s.pad, MAT.plate, side * 0.28, 1.44);
      part(g, s.joint, MAT.dark, shoulder.x, shoulder.y);
      limb(g, s.arm, shoulder, elbow);
      part(g, s.joint, MAT.dark, elbow.x, elbow.y, elbow.z);
      limb(g, s.arm, elbow, hand);
      part(g, s.hand, MAT.dark, hand.x, hand.y, hand.z);
    }
    part(g, s.rifle, MAT.dark, 0.02, 1.15, 0.32);
    part(g, s.barrel, MAT.dark, 0.02, 1.17, 0.64).rotation.x = Math.PI / 2;
    part(g, s.mag, MAT.frame, 0.02, 1.06, 0.38);
    // legs
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0.86, 0);
      g.add(hip);
      part(hip, s.thigh, MAT.frame, 0, -0.2);
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      hip.add(knee);
      part(knee, s.shin, MAT.frame, 0, -0.2);
      part(knee, s.guard, MAT.plate, 0, -0.16, 0.05);
      part(knee, s.foot, MAT.dark, 0, -0.41, 0.04);
      this.legs.push({ hip, knee });
    }
  }

  /** Walk cycle from how far it moved sideways; turns to face `eye`. */
  update(dt: number, eye: THREE.Vector3): void {
    const p = this.group.position;
    const moved = Math.abs(p.x - this.lastX);
    this.lastX = p.x;
    const speed = dt > 0 ? moved / dt : 0;
    this.stride += moved * 6;
    const swing = Math.min(1, speed / 3) * 0.55;
    this.legs.forEach((l, i) => {
      // sideways steps: legs swing out to the side and the lifted knee bends
      const phase = Math.sin(this.stride + i * Math.PI);
      l.hip.rotation.z = phase * swing * 0.6;
      l.knee.rotation.x = Math.max(0, -phase) * swing * 1.2;
    });
    this.group.rotation.y = Math.atan2(eye.x - p.x, eye.z - p.z);
  }
}
