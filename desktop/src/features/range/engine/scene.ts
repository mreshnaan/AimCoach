// The range room. Three backdrops: an open field under the pack's sky photo, or a light or dark workshop hall.
import * as THREE from 'three';

import { api } from '@/lib/api';

/** Distance from the player to the back wall, metres. */
export const WALL_Z = -22;
export const EYE_HEIGHT = 1.6;

export type Backdrop = 'sky' | 'light' | 'dark';
export const BACKDROPS: { id: Backdrop; name: string }[] = [
  { id: 'light', name: 'Light room' }, { id: 'dark', name: 'Dark room' }, { id: 'sky', name: 'Sky' },
];

/**
 * The game's arena colours: light and charcoal rooms (floor, wall, faint seams between tiles, sky) and the target
 * colour that reads on each (black on light, white on charcoal). Tiles are 2.4 m on the floor, 1.2 m on walls.
 */
const PALETTE = {
  light: { sky: '#c1c5cb', wall: '#d9dbdf', floor: '#c6c8cc', seam: '#a7abb1', target: 0x000000 },
  dark: { sky: '#14171c', wall: '#202024', floor: '#1a1a1e', seam: '#333338', target: 0xffffff },
  sky: { sky: '#c1c5cb', wall: '#d9dbdf', floor: '#c6c8cc', seam: '#a7abb1', target: 0x000000 },
};
const FLOOR_TILE = 2.4;
const WALL_TILE = 1.2;

/** One tile with a hairline seam on its edges, repeated across a surface. */
function seamTexture(base: string, seam: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.fillStyle = seam;
  g.fillRect(0, 0, size, 2);
  g.fillRect(0, 0, 2, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function surface(base: string, seam: string, width: number, height: number, tile: number): THREE.MeshStandardMaterial {
  const map = seamTexture(base, seam);
  map.repeat.set(width / tile, height / tile);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
}

export interface Room {
  scene: THREE.Scene;
  /** Surfaces bullets can mark. */
  walls: THREE.Object3D[];
  /** Ball colour that reads on this backdrop. */
  targetColor: number;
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

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), surface(c.floor, c.seam, 240, 240, FLOOR_TILE));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  if (kind === 'sky') {
    void loadSky(scene, skyFile!).catch(() => undefined);
    return { scene, walls: [floor], targetColor: c.target };
  }

  scene.fog = new THREE.Fog(c.sky, 45, 100);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(120, 32), surface(c.wall, c.seam, 120, 32, WALL_TILE));
  back.position.set(0, 16, WALL_Z);
  scene.add(back);
  const sideMat = surface(c.wall, c.seam, 60, 32, WALL_TILE);
  const side = (x: number) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(60, 32), sideMat);
    w.position.set(x, 16, WALL_Z + 30);
    w.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(w);
    return w;
  };
  return { scene, walls: [back, floor, side(-30), side(30)], targetColor: c.target };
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
