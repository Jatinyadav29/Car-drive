import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ROAD_HALF_WIDTH, SCENERY, WORLD } from '../config';
import { game } from '../engine/game';
import { smoothstep } from '../engine/math';
import { scrollZ, WORLD_SPAN } from './scroll';
import { createRadialTexture } from './textures';

const LAMP_COUNT = Math.ceil(WORLD_SPAN / WORLD.lampSpacing / 2) * 2; // even, so sides alternate cleanly
const LAMP_SPAN = LAMP_COUNT * WORLD.lampSpacing;
const POLE_X = ROAD_HALF_WIDTH + 1.4;
const GLOW_SIZE = 3.2;
const POOL_LIGHT_INTENSITY = 140;
const POOL_LIGHT_DISTANCE = 22;

const tmp = new THREE.Object3D();

/**
 * Street lamps. Their light on the road is a cheap additive "pool" decal;
 * one real point light hops to the lamp nearest the car so the bodywork
 * catches light as it passes underneath.
 */
export function Streetlights() {
  const poles = useRef<THREE.InstancedMesh>(null);
  const arms = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const glows = useRef<THREE.InstancedMesh>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const light = useRef<THREE.PointLight>(null);

  const glowTex = useMemo(() => createRadialTexture('rgba(255,214,160,1)', 'rgba(255,160,70,0)'), []);
  const poolTex = useMemo(() => createRadialTexture('rgba(255,190,120,0.95)', 'rgba(255,150,60,0)'), []);
  useEffect(
    () => () => {
      glowTex.dispose();
      poolTex.dispose();
    },
    [glowTex, poolTex],
  );

  useFrame(() => {
    const s = game.scroll;
    let nearest = Infinity;
    let nearestX = 0;
    for (let i = 0; i < LAMP_COUNT; i++) {
      const z = scrollZ(i * WORLD.lampSpacing, s, LAMP_SPAN);
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * POLE_X;
      const headX = x - side * SCENERY.lampArm;

      tmp.rotation.set(0, 0, 0);
      tmp.scale.set(1, 1, 1);
      tmp.position.set(x, WORLD.lampHeight / 2, z);
      tmp.updateMatrix();
      poles.current?.setMatrixAt(i, tmp.matrix);

      tmp.position.set(x - (side * SCENERY.lampArm) / 2, WORLD.lampHeight, z);
      tmp.updateMatrix();
      arms.current?.setMatrixAt(i, tmp.matrix);

      tmp.position.set(headX, WORLD.lampHeight - 0.08, z);
      tmp.updateMatrix();
      heads.current?.setMatrixAt(i, tmp.matrix);

      tmp.position.set(headX, WORLD.lampHeight - 0.2, z + 0.2);
      tmp.updateMatrix();
      glows.current?.setMatrixAt(i, tmp.matrix);

      tmp.position.set(headX * 0.85, 0.02, z);
      tmp.rotation.set(-Math.PI / 2, 0, 0);
      tmp.updateMatrix();
      pools.current?.setMatrixAt(i, tmp.matrix);

      if (Math.abs(z) < Math.abs(nearest)) {
        nearest = z;
        nearestX = headX;
      }
    }
    for (const m of [poles, arms, heads, glows, pools]) if (m.current) m.current.instanceMatrix.needsUpdate = true;
    if (light.current) {
      light.current.position.set(nearestX, WORLD.lampHeight - 0.4, nearest);
      // Fade out near the midpoint between lamps so the hop is invisible.
      light.current.intensity = POOL_LIGHT_INTENSITY * smoothstep(1 - Math.abs(nearest) / (WORLD.lampSpacing / 2));
    }
  });

  return (
    <group>
      <instancedMesh ref={poles} args={[undefined, undefined, LAMP_COUNT]} frustumCulled={false}>
        <cylinderGeometry args={[0.08, 0.11, WORLD.lampHeight, 8]} />
        <meshStandardMaterial color="#23272e" metalness={0.7} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, LAMP_COUNT]} frustumCulled={false}>
        <boxGeometry args={[SCENERY.lampArm, 0.08, 0.1]} />
        <meshStandardMaterial color="#23272e" metalness={0.7} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, LAMP_COUNT]} frustumCulled={false}>
        <boxGeometry args={[0.7, 0.14, 0.32]} />
        <meshBasicMaterial color={new THREE.Color(WORLD.lampColor).multiplyScalar(4)} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={glows} args={[undefined, undefined, LAMP_COUNT]} frustumCulled={false}>
        <planeGeometry args={[GLOW_SIZE, GLOW_SIZE]} />
        <meshBasicMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={pools} args={[undefined, undefined, LAMP_COUNT]} frustumCulled={false}>
        <planeGeometry args={[SCENERY.lampPoolSize, SCENERY.lampPoolSize * 1.4]} />
        <meshBasicMaterial
          map={poolTex}
          transparent
          opacity={SCENERY.lampPoolOpacity}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
      <pointLight ref={light} color={WORLD.lampColor} distance={POOL_LIGHT_DISTANCE} decay={2} />
    </group>
  );
}
