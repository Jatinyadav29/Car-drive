import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { TRAFFIC } from '../config';
import { game } from '../engine/game';
import { clamp } from '../engine/math';
import { PARTS, type PartDef, type PartMaterial, type PartShape } from './vehicleParts';

/** HDR colours (> 1) so lights cross the bloom threshold. */
const hdr = (hex: string, boost: number) => new THREE.Color(hex).multiplyScalar(boost);

function makeMaterial(kind: PartMaterial): THREE.Material {
  switch (kind) {
    case 'paint':
      return new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.55, roughness: 0.32 });
    case 'dark':
      return new THREE.MeshStandardMaterial({ color: '#16181d', metalness: 0.3, roughness: 0.6 });
    case 'glass':
      return new THREE.MeshStandardMaterial({ color: '#0c1220', metalness: 0.6, roughness: 0.08 });
    case 'tire':
      return new THREE.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.9 });
    case 'tail':
      return new THREE.MeshBasicMaterial({ color: hdr('#ff2414', 5), toneMapped: false });
    case 'blinkerL':
    case 'blinkerR':
    case 'amber':
      return new THREE.MeshBasicMaterial({ color: hdr('#ffa21f', 6), toneMapped: false });
    case 'reflector':
      return new THREE.MeshBasicMaterial({ color: hdr('#ff3a2a', 2), toneMapped: false });
    case 'cone':
      return new THREE.MeshStandardMaterial({ color: '#ff5a12', roughness: 0.5, emissive: '#ff3a00', emissiveIntensity: 0.25 });
    case 'white':
      return new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.25 });
    case 'barrier':
      return new THREE.MeshStandardMaterial({ color: '#f07a12', roughness: 0.5, emissive: '#c04a00', emissiveIntensity: 0.2 });
    case 'coin':
      return new THREE.MeshStandardMaterial({ color: '#ffcd4a', metalness: 0.88, roughness: 0.18, emissive: '#e89117', emissiveIntensity: 0.8 });
  }
}

function makeGeometry(shape: PartShape): THREE.BufferGeometry {
  switch (shape.type) {
    case 'box':
      return new THREE.BoxGeometry(...shape.size);
    case 'wheel':
      return new THREE.CylinderGeometry(shape.radius, shape.radius, shape.width, 12).rotateZ(Math.PI / 2);
    case 'cone':
      return new THREE.ConeGeometry(shape.radius, shape.height, 12);
    case 'cylinder':
      return new THREE.CylinderGeometry(shape.radius, shape.radius, shape.height, 16).rotateX(Math.PI / 2);
    case 'sphere':
      return new THREE.SphereGeometry(shape.radius, 10, 8);
  }
}


interface Batch {
  def: PartDef;
  mesh: THREE.InstancedMesh;
}

const tmpMatrix = new THREE.Matrix4();
const partMatrix = new THREE.Matrix4();
const vehicleMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpPos = new THREE.Vector3();
const unitScale = new THREE.Vector3(1, 1, 1);
const yAxis = new THREE.Vector3(0, 1, 0);
const paintColors = TRAFFIC.paintColors.map((c) => new THREE.Color(c));

export function Traffic() {
  const batches = useMemo<Batch[]>(() => {
    const materials = new Map<PartMaterial, THREE.Material>();
    return PARTS.map((def) => {
      if (!materials.has(def.material)) materials.set(def.material, makeMaterial(def.material));
      const capacity = TRAFFIC.maxObstacles * def.offsets.length;
      const mesh = new THREE.InstancedMesh(makeGeometry(def.shape), materials.get(def.material)!, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      if (def.material === 'paint') {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      }
      return { def, mesh };
    });
  }, []);

  useEffect(
    () => () => {
      const materials = new Set<THREE.Material>();
      for (const b of batches) {
        b.mesh.geometry.dispose();
        materials.add(b.mesh.material as THREE.Material);
        b.mesh.dispose();
      }
      materials.forEach((m) => m.dispose());
    },
    [batches],
  );

  useFrame(() => {
    const t = game.time;
    const blinkOn = Math.sin(t * Math.PI * 2 * TRAFFIC.blinkHz) > 0;
    const barrierOn = Math.sin(t * Math.PI * 2 * TRAFFIC.barrierFlashHz) > 0;
    for (const { def, mesh } of batches) {
      let n = 0;
      for (const o of game.obstacles) {
        if (!o.active || o.kind !== def.kind) continue;
        if (def.material === 'blinkerL' || def.material === 'blinkerR') {
          const signalling = o.laneChange === 'blinking' || o.laneChange === 'moving';
          const left = o.toLane < o.lane;
          if (!signalling || !blinkOn || left !== (def.material === 'blinkerL')) continue;
        }
        if (def.material === 'amber' && !barrierOn) continue;

        let yaw = 0;
        if (o.laneChange === 'moving') {
          const k = clamp(o.laneChangeT / TRAFFIC.laneChangeSeconds, 0, 1);
          yaw = -Math.sin(Math.PI * k) * TRAFFIC.laneChangeYaw * Math.sign(o.toLane - o.lane);
        }
        if (o.kind === 'coin') yaw = Math.sin(t * 1.8 + o.id) * 0.45;
        tmpQuat.setFromAxisAngle(yAxis, yaw + (o.speed < 0 ? Math.PI : 0) + (o.kind === 'cone' ? o.variant * Math.PI : 0));
        vehicleMatrix.compose(tmpPos.set(o.x, 0, o.z), tmpQuat, unitScale);
        for (const [x, y, z] of def.offsets) {
          partMatrix.makeTranslation(x, y, z);
          tmpMatrix.multiplyMatrices(vehicleMatrix, partMatrix);
          mesh.setMatrixAt(n, tmpMatrix);
          if (mesh.instanceColor) mesh.setColorAt(n, paintColors[o.colorIndex]);
          n++;
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      {batches.map((b, i) => (
        <primitive key={i} object={b.mesh} />
      ))}
    </group>
  );
}
