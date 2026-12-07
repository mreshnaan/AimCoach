// Guns with no first-person file: the game's world model read as it is (int16 positions and normals, uint16 uvs
// and indices; cm, Z-up, X forward), or a plain block gun. Held at a fixed spot bottom right.
import * as THREE from 'three';

import { packTexture } from '@/features/range/engine/textures';
import type { HeldGun } from '@/features/range/engine/viewgun';
import { api } from '@/lib/api';

interface Part { texture: string | null; verts: number; tris: number; pos: number; nrm: number; uv: number; idx: number }
interface WorldFile { posScale: number; uvMax: number; parts: Part[] }

const REST = new THREE.Vector3(0.16, -0.15, -0.38);
const ADS = new THREE.Vector3(0, -0.075, -0.3);
/** Gun length on screen, metres in the viewmodel scene. */
const LENGTH = 0.62;
const FOV = 68;

/** Game axes (X forward, Y left, Z up) to three.js (-Z forward, X right, Y up), scaled. */
function axes(src: ArrayLike<number>, scale: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    out[i] = -src[i + 1] * scale;
    out[i + 1] = src[i + 2] * scale;
    out[i + 2] = -src[i] * scale;
  }
  return out;
}

function partGeometry(bin: ArrayBuffer, f: WorldFile, p: Part): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = new Int16Array(bin, p.pos, p.verts * 3);
  const nrm = new Int16Array(bin, p.nrm, p.verts * 3);
  const uv = new Uint16Array(bin, p.uv, p.verts * 2);
  g.setAttribute('position', new THREE.BufferAttribute(axes(pos, 0.01 / f.posScale), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(axes(nrm, 1 / 32767), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv, (x) => (x / 65535) * f.uvMax), 2));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p.idx, p.tris * 3), 1));
  return g;
}

const models = new Map<string, Promise<THREE.Group>>();

/** The world model, built once per gun (clone it per use). */
function worldModel(id: string): Promise<THREE.Group> {
  let m = models.get(id);
  if (!m) {
    m = (async () => {
      const [jsonBuf, bin] = await Promise.all([api.weaponPackFile(`models/${id}.json`), api.weaponPackFile(`models/${id}.bin`)]);
      const file = JSON.parse(new TextDecoder().decode(jsonBuf)) as WorldFile;
      const group = new THREE.Group();
      for (const part of file.parts.filter((p) => p.texture)) {
        const map = await packTexture(part.texture!);
        const mat = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x3a3f47, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
        group.add(new THREE.Mesh(partGeometry(bin, file, part), mat));
      }
      return group;
    })();
    models.set(id, m);
    m.catch(() => models.delete(id));
  }
  return m;
}

export function blockGun(): THREE.Group {
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.4 });
  const g = new THREE.Group();
  const part = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    g.add(m);
  };
  part(0.05, 0.07, 0.42, 0, 0, -0.1);
  part(0.025, 0.025, 0.3, 0, 0.015, -0.45);
  part(0.04, 0.12, 0.05, 0, -0.08, 0.02);
  part(0.045, 0.06, 0.16, 0, -0.01, 0.2);
  return g;
}

/** Holds a model at a fixed spot, scaled to a set length, moving to the centre when aiming. */
export function fixedHold(model: THREE.Object3D): HeldGun {
  const holder = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const s = LENGTH / Math.max(size.z, 1e-3);
  model.scale.setScalar(s);
  model.position.copy(box.getCenter(new THREE.Vector3()).multiplyScalar(-s));
  holder.add(model);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, size.y * s * 0.15, -LENGTH / 2);
  holder.add(muzzle);
  const setAds = (k: number) => holder.position.lerpVectors(REST, ADS, k);
  setAds(0);
  return { object: holder, fov: FOV, muzzle, setAds };
}

export async function worldGun(id: string): Promise<HeldGun> {
  return fixedHold((await worldModel(id)).clone());
}
