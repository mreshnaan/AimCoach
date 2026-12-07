// Textures from the weapon pack, decoded once and shared (the GPU copy is reused by every run).
import * as THREE from 'three';

import { api } from '@/lib/api';

const cache = new Map<string, Promise<THREE.Texture | null>>();

/** A pack image as a texture; `flip` for images in the usual bottom-up UV convention. Null when missing. */
export function packTexture(name: string, folder = 'textures', flip = false): Promise<THREE.Texture | null> {
  const key = `${folder}/${name}:${flip}`;
  let t = cache.get(key);
  if (!t) {
    t = api.weaponPackFile(`${folder}/${name}`)
      .then((buf) => createImageBitmap(new Blob([buf]), flip ? { imageOrientation: 'flipY' } : {}))
      .then((img) => {
        const tex = new THREE.Texture(img);
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        return tex;
      })
      .catch(() => null);
    cache.set(key, t);
  }
  return t;
}
