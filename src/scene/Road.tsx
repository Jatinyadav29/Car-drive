import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ROAD_HALF_WIDTH, ROAD_TEXTURE, SCENERY, WORLD } from '../config';
import { game } from '../engine/game';
import { useGameStore } from '../state/store';
import { scrollZ, WORLD_CENTER_Z, WORLD_SPAN } from './scroll';
import { createGroundTexture, createRoadTexture } from './textures';

const GROUND_WIDTH = 600;
const GROUND_TILE = 8;
const tmp = new THREE.Object3D();

/** Road surface, verges, guard rails and posts. Five draw calls in total. */
export function Road() {
  const gl = useThree((s) => s.gl);
  const wet = useGameStore((s) => s.settings.weather === 'rain');
  const roadTex = useMemo(() => {
    const t = createRoadTexture(gl.capabilities.getMaxAnisotropy());
    t.repeat.set(1, WORLD_SPAN / ROAD_TEXTURE.tileLength);
    return t;
  }, [gl]);
  const groundTex = useMemo(() => {
    const t = createGroundTexture();
    t.repeat.set(GROUND_WIDTH / GROUND_TILE, WORLD_SPAN / GROUND_TILE);
    return t;
  }, []);
  const posts = useRef<THREE.InstancedMesh>(null);
  const postCount = Math.ceil(WORLD_SPAN / WORLD.postSpacing);
  const postSpan = postCount * WORLD.postSpacing;
  const railX = ROAD_HALF_WIDTH + SCENERY.railOffset;

  useEffect(
    () => () => {
      roadTex.dispose();
      groundTex.dispose();
    },
    [roadTex, groundTex],
  );

  useFrame(() => {
    const s = game.scroll;
    roadTex.offset.y = (s / ROAD_TEXTURE.tileLength) % 1;
    groundTex.offset.y = ((s / GROUND_TILE) % 1) * (WORLD_SPAN / GROUND_TILE);
    const mesh = posts.current;
    if (!mesh) return;
    for (let i = 0; i < postCount; i++) {
      const z = scrollZ(i * WORLD.postSpacing, s, postSpan);
      for (let side = 0; side < 2; side++) {
        tmp.position.set(side === 0 ? -railX : railX, SCENERY.postHeight / 2, z);
        tmp.updateMatrix();
        mesh.setMatrixAt(i * 2 + side, tmp.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, WORLD_CENTER_Z]} receiveShadow>
        <planeGeometry args={[ROAD_HALF_WIDTH * 2, WORLD_SPAN]} />
        <meshStandardMaterial
          map={roadTex}
          roughness={wet ? 0.16 : 0.62}
          metalness={wet ? 0.42 : 0.15}
          envMapIntensity={wet ? 1.25 : 0.4}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, WORLD_CENTER_Z]}>
        <planeGeometry args={[GROUND_WIDTH, WORLD_SPAN]} />
        <meshStandardMaterial map={groundTex} roughness={1} metalness={0} />
      </mesh>
      {[-railX, railX].map((x) => (
        <mesh key={x} position={[x, SCENERY.railHeight, WORLD_CENTER_Z]}>
          <boxGeometry args={[0.1, 0.32, WORLD_SPAN]} />
          <meshStandardMaterial color="#8d96a3" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      <instancedMesh ref={posts} args={[undefined, undefined, postCount * 2]} frustumCulled={false}>
        <boxGeometry args={[0.12, SCENERY.postHeight, 0.12]} />
        <meshStandardMaterial color="#59606b" metalness={0.6} roughness={0.45} />
      </instancedMesh>
    </group>
  );
}
