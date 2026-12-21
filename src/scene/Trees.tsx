import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { WORLD } from '../config';
import { game } from '../engine/game';
import { createRng } from '../engine/math';
import { scrollZ, WORLD_SPAN } from './scroll';

interface Tree {
  x: number;
  base: number;
  h: number;
  r: number;
}

const tmp = new THREE.Object3D();
const TREE_SEED = 4242;

/** Pine silhouettes along the verges: three instanced meshes. */
export function Trees({ fraction }: { fraction: number }) {
  const count = Math.max(0, Math.min(WORLD.treeCount, Math.round(WORLD.treeCount * fraction)));
  const trees = useMemo<Tree[]>(() => {
    const rng = createRng(TREE_SEED);
    return Array.from({ length: WORLD.treeCount }, () => ({
      x: (rng.chance(0.5) ? -1 : 1) * rng.range(WORLD.treeBand[0], WORLD.treeBand[1]),
      base: rng.range(0, WORLD_SPAN),
      h: rng.range(3.5, 8),
      r: rng.range(1.1, 2.1),
    }));
  }, []);

  const trunks = useRef<THREE.InstancedMesh>(null);
  const lower = useRef<THREE.InstancedMesh>(null);
  const upper = useRef<THREE.InstancedMesh>(null);

  useFrame(() => {
    const s = game.scroll;
    for (let i = 0; i < count; i++) {
      const t = trees[i];
      const z = scrollZ(t.base, s, WORLD_SPAN);
      tmp.position.set(t.x, t.h * 0.15, z);
      tmp.scale.set(1, t.h * 0.3, 1);
      tmp.updateMatrix();
      trunks.current?.setMatrixAt(i, tmp.matrix);
      tmp.position.set(t.x, t.h * 0.5, z);
      tmp.scale.set(t.r, t.h * 0.7, t.r);
      tmp.updateMatrix();
      lower.current?.setMatrixAt(i, tmp.matrix);
      tmp.position.set(t.x, t.h * 0.85, z);
      tmp.scale.set(t.r * 0.65, t.h * 0.45, t.r * 0.65);
      tmp.updateMatrix();
      upper.current?.setMatrixAt(i, tmp.matrix);
    }
    for (const m of [trunks, lower, upper]) {
      if (!m.current) continue;
      m.current.count = count;
      m.current.instanceMatrix.needsUpdate = true;
    }
  }, -0.5);

  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, WORLD.treeCount]} frustumCulled={false}>
        <cylinderGeometry args={[0.1, 0.16, 1, 5]} />
        <meshStandardMaterial color="#1c1410" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={lower} args={[undefined, undefined, WORLD.treeCount]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial color="#0f2a22" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={upper} args={[undefined, undefined, WORLD.treeCount]} frustumCulled={false}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial color="#133328" roughness={0.9} />
      </instancedMesh>
    </group>
  );
}
