import * as THREE from 'three';

import { offAngle, raySphere } from '@/features/range/engine/targets';

describe('targets', () => {
  const eye = new THREE.Vector3(0, 0, 0);
  const forward = new THREE.Vector3(0, 0, -1);

  it('hits a sphere ahead and misses one to the side', () => {
    expect(raySphere(eye, forward, new THREE.Vector3(0, 0, -10), 1)).toBeCloseTo(9);
    expect(raySphere(eye, forward, new THREE.Vector3(2, 0, -10), 1)).toBeNull();
    expect(raySphere(eye, forward, new THREE.Vector3(0, 0, 10), 1)).toBeNull();
  });

  it('measures how far off a shot was', () => {
    expect(offAngle(eye, forward, new THREE.Vector3(10, 0, -10))).toBeCloseTo(45);
  });
});
