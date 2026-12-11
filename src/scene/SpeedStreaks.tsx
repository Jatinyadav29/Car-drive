import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { EFFECTS, PLAYER } from '../config';
import { game } from '../engine/game';
import { clamp, createRng, smoothstep } from '../engine/math';

const NEAR_Z = 12;
const FAR_Z = -140;
const STREAK_SPEED_FACTOR = 1.8;
const STREAK_LENGTH_PER_MS = 0.12;
const tmp = new THREE.Object3D();

/** Light streaks rushing past the camera at speed: one instanced draw call. */
export function SpeedStreaks({ count = EFFECTS.streakCount }: { count?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const streaks = useMemo(() => {
    const rng = createRng(77);
    return Array.from({ length: count }, () => {
      const side = rng.chance(0.5) ? -1 : 1;
      return { x: side * rng.range(4, 16), y: rng.range(0.3, 7), z: rng.range(FAR_Z, NEAR_Z) };
    });
  }, [count]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const p = game.player;
    const frac = clamp(p.speed / PLAYER.nitroSpeed, 0, 1);
    const visibility = smoothstep((frac - EFFECTS.streakStart) / (1 - EFFECTS.streakStart));
    if (material.current) material.current.opacity = visibility * (p.boosting ? 0.9 : 0.45);
    const m = mesh.current;
    if (!m) return;
    // Stays rendered at zero opacity so its shader compiles during warm-up.
    if (visibility <= 0.01) return;
    const length = 0.5 + p.speed * STREAK_LENGTH_PER_MS * (p.boosting ? 1.6 : 1);
    streaks.forEach((s, i) => {
      s.z += p.speed * STREAK_SPEED_FACTOR * dt;
      if (s.z > NEAR_Z) s.z -= NEAR_Z - FAR_Z;
      tmp.position.set(s.x + p.x * 0.5, s.y, s.z);
      tmp.scale.set(1, 1, length);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[0.025, 0.025, 1]} />
      <meshBasicMaterial
        ref={material}
        color={new THREE.Color(1.4, 1.5, 1.9)}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
        fog={false}
      />
    </instancedMesh>
  );
}
