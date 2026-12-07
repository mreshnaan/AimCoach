// The range room: a plain grey hall with a grid floor and a back wall, lit evenly so targets stand out.
import * as THREE from 'three';

/** Distance from the player to the back wall, metres. */
export const WALL_Z = -22;
export const EYE_HEIGHT = 1.6;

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

export function buildRoom(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1f26);
  scene.fog = new THREE.Fog(0x1b1f26, 40, 90);
  scene.add(new THREE.HemisphereLight(0xe8eefc, 0x2a2e36, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(4, 10, 6);
  scene.add(sun);

  const floorTex = gridTexture('#2a2f38', '#3a414d', 4);
  floorTex.repeat.set(30, 30);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const wallTex = gridTexture('#3b414c', '#474e5b', 2);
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
  const walls = [back, floor, side(-30), side(30)];
  return { scene, walls };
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
