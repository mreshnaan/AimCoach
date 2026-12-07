// Loads a gun model from the weapon pack: planar float32 positions (cm, Z-up, +X forward), normals, uvs, uint32 indices.
import * as THREE from 'three';

import { api } from '@/lib/api';

interface PartMeta {
  name: string;
  texture: string | null;
  verts: number;
  tris: number;
  pos: number;
  nrm: number;
  uv: number;
  idx: number;
}

const textures = new Map<string, Promise<THREE.Texture | null>>();

function texture(name: string): Promise<THREE.Texture | null> {
  let t = textures.get(name);
  if (!t) {
    t = api.weaponPackFile(`textures/${name}`)
      .then((buf) => createImageBitmap(new Blob([buf])))
      .then((img) => {
        const tex = new THREE.Texture(img);
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        return tex;
      })
      .catch(() => null);
    textures.set(name, t);
  }
  return t;
}

/** Game axes (X forward, Z up, cm) to three.js (-Z forward, Y up, metres). */
function toThree(src: Float32Array, scale: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    out[i] = -src[i + 1] * scale;
    out[i + 1] = src[i + 2] * scale;
    out[i + 2] = -src[i] * scale;
  }
  return out;
}

export function geometry(bin: ArrayBuffer, p: PartMeta): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(toThree(new Float32Array(bin, p.pos, p.verts * 3), 0.01), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(toThree(new Float32Array(bin, p.nrm, p.verts * 3), 1), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, p.uv, p.verts * 2), 2));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, p.idx, p.tris * 3), 1));
  g.computeBoundingBox();
  return g;
}

const models = new Map<string, Promise<THREE.Group>>();

/** The gun's model (shared; clone before changing it). Rejects when the pack has none. */
export function gunModel(id: string): Promise<THREE.Group> {
  let m = models.get(id);
  if (!m) {
    m = (async () => {
      const [metaBuf, bin] = await Promise.all([api.weaponPackFile(`models/${id}.json`), api.weaponPackFile(`models/${id}.bin`)]);
      const meta = JSON.parse(new TextDecoder().decode(metaBuf)) as { parts: PartMeta[] };
      const group = new THREE.Group();
      for (const part of meta.parts) {
        const map = part.texture ? await texture(part.texture) : null;
        const mat = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x3a3f47, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
        group.add(new THREE.Mesh(geometry(bin, part), mat));
      }
      return group;
    })();
    models.set(id, m);
    m.catch(() => models.delete(id));
  }
  return m;
}

/** A plain stand-in gun for when no model is imported. */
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
