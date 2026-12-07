// Reads the game's first-person gun file as it is (gun mesh, arms rig, animations) and holds the gun the way the
// game does: the rig is posed with its idle / aim-down-sights animation and the gun hangs on the weapon bone.
// Only the gun is drawn; the arms rig is used for the pose and never shown.
import * as THREE from 'three';

import { packTexture } from '@/features/range/engine/textures';
import { api } from '@/lib/api';

interface Skel { names: string[]; parents: number[]; t: number[]; q: number[] }
interface Anim { frames: number; bones: number[] }
interface ViewFile {
  toViewQuat: [number, number, number, number];
  camera: [number, number, number];
  attach: { bone: string; q: [number, number, number, number] };
  gun: { verts: number; tris: number; skeleton: Skel; texture: string };
  arms: { skeleton: Skel };
  anims: Record<string, Anim>;
  offsets: Record<string, [number, number]>;
}

/** A gun in the hands: its object for the viewmodel scene, the camera FOV it is made for, and its muzzle. */
export interface HeldGun {
  object: THREE.Object3D;
  fov: number;
  muzzle: THREE.Object3D | null;
  /** 0 = hip, 1 = aiming down sights. */
  setAds(k: number): void;
}

/** The game's viewmodel camera FOV (vertical degrees). */
const VIEW_FOV = 50;

function bones(s: Skel): { root: THREE.Bone; list: THREE.Bone[]; index: Map<string, number> } {
  const list = s.names.map((name, i) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(s.t[i * 3], s.t[i * 3 + 1], s.t[i * 3 + 2]);
    b.quaternion.set(s.q[i * 4], s.q[i * 4 + 1], s.q[i * 4 + 2], s.q[i * 4 + 3]);
    return b;
  });
  let root = list[0];
  list.forEach((b, i) => (s.parents[i] < 0 ? (root = b) : list[s.parents[i]].add(b)));
  return { root, list, index: new Map(s.names.map((n, i) => [n, i])) };
}

/** First frame of an animation: per listed bone, position (3) and rotation (4). */
function firstFrame(bin: ArrayBuffer, file: ViewFile, name: string): Map<number, { t: THREE.Vector3; q: THREE.Quaternion }> {
  const anim = file.anims[name];
  const at = file.offsets[`${name}.anim`];
  const out = new Map<number, { t: THREE.Vector3; q: THREE.Quaternion }>();
  if (!anim || !at) return out;
  const f = new Float32Array(bin, at[0], anim.bones.length * 7);
  anim.bones.forEach((bone, i) => {
    const o = i * 7;
    out.set(bone, { t: new THREE.Vector3(f[o], f[o + 1], f[o + 2]), q: new THREE.Quaternion(f[o + 3], f[o + 4], f[o + 5], f[o + 6]).normalize() });
  });
  return out;
}

/** The gun mesh: float32 positions, normals, uvs, then skin indices and weights (4 bytes each), uint16 indices. */
function gunGeometry(bin: ArrayBuffer, file: ViewFile): THREE.BufferGeometry {
  const { verts: v, tris } = file.gun;
  const start = file.offsets['gun.mesh'][0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, start, v * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, start + v * 12, v * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, start + v * 24, v * 2), 2));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, start + v * 40, tris * 3), 1));
  return g;
}

interface Loaded { file: ViewFile; bin: ArrayBuffer; geometry: THREE.BufferGeometry; material: THREE.Material }

/** Files are read and the mesh is built once per gun; every run reuses them. */
const loaded = new Map<string, Promise<Loaded>>();

function load(id: string): Promise<Loaded> {
  let p = loaded.get(id);
  if (!p) {
    p = (async () => {
      const [jsonBuf, bin] = await Promise.all([api.weaponPackFile(`viewmodels/${id}.json`), api.weaponPackFile(`viewmodels/${id}.bin`)]);
      const file = JSON.parse(new TextDecoder().decode(jsonBuf)) as ViewFile;
      const map = await packTexture(file.gun.texture);
      const material = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x3a3f47, roughness: 0.55, metalness: 0.35 });
      return { file, bin, geometry: gunGeometry(bin, file), material };
    })();
    loaded.set(id, p);
    p.catch(() => loaded.delete(id));
  }
  return p;
}

export async function viewGun(id: string): Promise<HeldGun> {
  const { file, bin, geometry, material } = await load(id);

  // model space (cm, Z-up, X forward) -> view space (metres, camera at the eye)
  const view = new THREE.Group();
  const q = new THREE.Quaternion(...file.toViewQuat);
  view.quaternion.copy(q);
  view.scale.setScalar(0.01);
  view.position.set(...file.camera).applyQuaternion(q).multiplyScalar(0.01).negate();

  const arms = bones(file.arms.skeleton);
  view.add(arms.root);
  const hand = new THREE.Group();
  hand.quaternion.set(...file.attach.q);
  arms.list[arms.index.get(file.attach.bone) ?? 0].add(hand);
  const gunRig = bones(file.gun.skeleton);
  hand.add(gunRig.root);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  hand.add(mesh);

  const idle = firstFrame(bin, file, 'armsIdle');
  const ads = firstFrame(bin, file, 'armsAds');
  const posed = [...new Set([...idle.keys(), ...ads.keys()])];
  const setAds = (k: number) => {
    for (const i of posed) {
      const a = idle.get(i);
      const b = ads.get(i) ?? a;
      if (!a || !b) continue;
      arms.list[i].position.lerpVectors(a.t, b.t, k);
      arms.list[i].quaternion.slerpQuaternions(a.q, b.q, k);
    }
  };
  setAds(0);
  const muzzle = gunRig.list[gunRig.index.get('Muzzle') ?? -1] ?? null;
  return { object: view, fov: VIEW_FOV, muzzle, setAds };
}
