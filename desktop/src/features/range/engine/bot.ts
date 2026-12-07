// A robot-style training bot built from simple shapes (no outside model): metal body, glowing visor, and a yellow
// outline of fixed screen width so it reads at any distance. Legs walk while it moves; it always faces the player.
// Geometries and materials are built once and shared by every bot.
import * as THREE from 'three';

/** Head centre height when standing, metres (eye level). */
export const BOT_HEAD_Y = 1.62;

const OUTLINE_PX = 2.2;
const outlineUniforms = { viewport: { value: new THREE.Vector2(1920, 1080) }, px: { value: OUTLINE_PX }, color: { value: new THREE.Color(0xffd400) } };

/** Inverted hull pushed out along the normal in screen space: a constant-width outline. */
const outlineMat = new THREE.ShaderMaterial({
  uniforms: outlineUniforms,
  side: THREE.BackSide,
  vertexShader: `
    uniform vec2 viewport; uniform float px;
    void main() {
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy;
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

const metal = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.38, metalness: 0.55 });
const joint = new THREE.MeshStandardMaterial({ color: 0x565d68, roughness: 0.5, metalness: 0.4 });
const visor = new THREE.MeshStandardMaterial({ color: 0x0a1a22, emissive: 0x38d6ff, emissiveIntensity: 1.4, roughness: 0.2 });

const capsule = (r: number, len: number, sx = 1, sz = 1) => new THREE.CapsuleGeometry(r, len, 6, 14).scale(sx, 1, sz);
const ball = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz);

let shapes: ReturnType<typeof buildShapes> | null = null;
function buildShapes() {
  return {
    head: ball(0.13, 1, 1.12, 1.05), visor: new THREE.BoxGeometry(0.17, 0.05, 0.05), neck: capsule(0.045, 0.06),
    chest: capsule(0.17, 0.2, 1.25, 0.75), belly: capsule(0.12, 0.1, 1, 0.8), hips: ball(0.13, 1.3, 0.7, 0.9),
    shoulder: ball(0.07), upperArm: capsule(0.05, 0.22), forearm: capsule(0.045, 0.2), hand: ball(0.05),
    thigh: capsule(0.07, 0.3), shin: capsule(0.055, 0.3), foot: ball(0.06, 0.8, 0.5, 1.6),
  };
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0, outline = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  if (outline) m.add(new THREE.Mesh(geo, outlineMat));
  return m;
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
    part(g, s.head, metal, 0, BOT_HEAD_Y);
    part(g, s.visor, visor, 0, BOT_HEAD_Y + 0.02, 0.11, false);
    part(g, s.neck, joint, 0, 1.47);
    part(g, s.chest, metal, 0, 1.27);
    part(g, s.belly, joint, 0, 1.02);
    part(g, s.hips, metal, 0, 0.9);
    for (const side of [-1, 1]) {
      part(g, s.shoulder, joint, side * 0.25, 1.37);
      part(g, s.upperArm, metal, side * 0.29, 1.2).rotation.z = side * 0.12;
      part(g, s.forearm, metal, side * 0.32, 0.96);
      part(g, s.hand, joint, side * 0.33, 0.8);
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0.85, 0);
      g.add(hip);
      part(hip, s.thigh, metal, 0, -0.2);
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      hip.add(knee);
      part(knee, s.shin, metal, 0, -0.2);
      part(knee, s.foot, joint, 0, -0.4, 0.05);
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
      const phase = Math.sin(this.stride + i * Math.PI);
      // sideways steps: legs swing out to the side and the lifted knee bends
      l.hip.rotation.z = phase * swing * 0.6;
      l.knee.rotation.x = Math.max(0, -phase) * swing * 1.2;
    });
    this.group.rotation.y = Math.atan2(eye.x - p.x, eye.z - p.z);
  }
}
