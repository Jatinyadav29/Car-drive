import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { WEATHER } from '../config';
import { game } from '../engine/game';

const randomAt = (index: number, salt: number) => {
  let value = (Math.imul(index + 1, 0x45d9f3b) + salt) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
};

/** One low-cost line segment per falling rain streak. */
export function Rain() {
  const rain = useMemo(() => {
    const count = WEATHER.rainCount;
    const x = new Float32Array(count);
    const y = new Float32Array(count);
    const z = new Float32Array(count);
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      x[i] = (randomAt(i, 3) - 0.5) * 38;
      y[i] = 1 + randomAt(i, 7) * 17;
      z[i] = -50 + randomAt(i, 11) * 68;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({ color: '#a8d9ff', transparent: true, opacity: 0.46, depthWrite: false });
    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    lines.renderOrder = 8;
    return { count, x, y, z, positions, geometry, material, lines };
  }, []);

  useEffect(() => () => {
    rain.geometry.dispose();
    rain.material.dispose();
  }, [rain]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    rain.lines.position.x = game.player.x;
    const follow = game.player.speed * WEATHER.rainFollowSpeed * dt;
    for (let i = 0; i < rain.count; i++) {
      rain.y[i] -= WEATHER.rainFallSpeed * dt;
      rain.z[i] += follow;
      if (rain.y[i] < 0.5 || rain.z[i] > 18) {
        rain.x[i] = (Math.random() - 0.5) * 38;
        rain.y[i] = 14 + Math.random() * 5;
        rain.z[i] = -50 + Math.random() * 32;
      }
      const offset = i * 6;
      rain.positions[offset] = rain.x[i];
      rain.positions[offset + 1] = rain.y[i];
      rain.positions[offset + 2] = rain.z[i];
      rain.positions[offset + 3] = rain.x[i] - 0.12;
      rain.positions[offset + 4] = rain.y[i] - 0.82;
      rain.positions[offset + 5] = rain.z[i] + 0.08;
    }
    const attr = rain.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  });

  return <primitive object={rain.lines} />;
}
