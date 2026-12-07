// The range room. Three backdrops: an open field under the pack's sky photo, or a light or dark workshop hall.
import * as THREE from 'three';

import { api } from '@/lib/api';

/** Distance from the player to the back wall, metres. */
export const WALL_Z = -22;
export const EYE_HEIGHT = 1.6;

export type Backdrop = 'sky' | 'light' | 'dark';
export const BACKDROPS: { id: Backdrop; name: string }[] = [
  { id: 'sky', name: 'Sky' }, { id: 'light', name: 'Light room' }, { id: 'dark', name: 'Dark room' },
];

/** Workshop colours (the pack's target workshop look). */
const PALETTE = {
  light: { sky: '#f4f6f8', wall: '#f4f6f8', floor: '#d9dee4', line: '#c3cad3' },
  dark: { sky: '#0c0f14', wall: '#11151c', floor: '#1c222b', line: '#2a323e' },
  sky: { sky: '#a9c4dd', wall: '#f4f6f8', floor: '#8d9a7a', line: '#7c8a69' },
};

function gridTexture(base: string, line: string, cells: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = line;
  g.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    const p = (i / cells) * size;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, size); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(size, p); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export interface Room {
  scene: THREE.Scene;
  /** Surfaces bullets can mark. */
  walls: THREE.Object3D[];
}

/** The sky photo as the scene background (kept as the plain sky colour when there is none). */
async function loadSky(scene: THREE.Scene, file: string): Promise<void> {
  const img = await createImageBitmap(new Blob([await api.weaponPackFile(`range/${file}`)]), { imageOrientation: 'flipY' });
  const tex = new THREE.Texture(img);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  scene.background = tex;
}

export function buildRoom(backdrop: Backdrop, skyFile: string | null): Room {
  const kind = backdrop === 'sky' && !skyFile ? 'light' : backdrop;
  const c = PALETTE[kind];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(c.sky);
  scene.add(new THREE.HemisphereLight(0xffffff, kind === 'dark' ? 0x20242c : 0x8a8f96, kind === 'dark' ? 1.6 : 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, kind === 'dark' ? 1.1 : 1.4);
  sun.position.set(4, 10, 6);
  scene.add(sun);

  const floorTex = gridTexture(c.floor, c.line, 4);
  floorTex.repeat.set(60, 60);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  if (kind === 'sky') {
    void loadSky(scene, skyFile!).catch(() => undefined);
    return { scene, walls: [floor] };
  }

  scene.fog = new THREE.Fog(c.sky, 45, 100);
  const wallTex = gridTexture(c.wall, c.line, 2);
  wallTex.repeat.set(30, 8);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(120, 32), wallMat);
  back.position.set(0, 16, WALL_Z);
  scene.add(back);
  const side = (x: number) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(60, 32), wallMat);
    w.position.set(x, 16, WALL_Z + 30);
    w.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(w);
    return w;
  };
  return { scene, walls: [back, floor, side(-30), side(30)] };
}

export function makeRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

/** Vertical FOV for a horizontal FOV at this aspect (the game uses 103 degrees horizontal). */
export function verticalFov(horizontalDeg: number, aspect: number): number {
  const h = THREE.MathUtils.degToRad(horizontalDeg);
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / aspect));
}
