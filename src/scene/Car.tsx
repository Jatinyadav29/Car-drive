import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ASSETS, CAR_VISUAL, ROAD, WORLD } from '../config';
import { game, type Game } from '../engine/game';
import { clamp, damp } from '../engine/math';
import { useGameStore } from '../state/store';
import { createRadialTexture } from './textures';

interface Wheel {
  bone: THREE.Object3D;
  spin: number;
  front: boolean;
  rest: THREE.Quaternion;
}

const findNode = (root: THREE.Object3D, names: readonly string[]) => {
  for (const n of names) {
    const node = root.getObjectByName(n) ?? root.getObjectByName(n.replace('.', ''));
    if (node) return node;
  }
  return null;
};

/** Wheel bones spin around their local Y axis in this rig. */
const SPIN_AXIS = new THREE.Vector3(0, 1, 0);
const steerQuat = new THREE.Quaternion();
const spinQuat = new THREE.Quaternion();

/** Measured layout of the normalised model. */
interface Layout {
  size: THREE.Vector3;
  wheels: Wheel[];
  steerAxis: THREE.Vector3;
  wheelRadius: number;
}

function prepareModel(scene: THREE.Object3D): Layout {
  scene.position.set(0, 0, 0);
  scene.quaternion.identity();
  scene.scale.setScalar(1);
  scene.updateMatrixWorld(true);

  // Orient so the front axle points to -z.
  const fl = findNode(scene, CAR_VISUAL.wheelNames[0].names);
  const fr = findNode(scene, CAR_VISUAL.wheelNames[1].names);
  const bl = findNode(scene, CAR_VISUAL.wheelNames[2].names);
  const br = findNode(scene, CAR_VISUAL.wheelNames[3].names);
  if (fl && fr && bl && br) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const front = fl.getWorldPosition(a).add(fr.getWorldPosition(b)).multiplyScalar(0.5);
    const back = bl.getWorldPosition(new THREE.Vector3()).add(br.getWorldPosition(b)).multiplyScalar(0.5);
    const dir = front.sub(back).setY(0);
    if (dir.lengthSq() > 1e-6) scene.quaternion.setFromUnitVectors(dir.normalize(), new THREE.Vector3(0, 0, -1));
  }
  scene.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(scene);
  const raw = box.getSize(new THREE.Vector3());
  scene.scale.setScalar(CAR_VISUAL.width / Math.max(raw.x, 0.001));
  scene.updateMatrixWorld(true);
  box.setFromObject(scene);
  const center = box.getCenter(new THREE.Vector3());
  scene.position.set(-center.x, -box.min.y, -center.z);
  scene.updateMatrixWorld(true);
  box.setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());

  const materials = new Map<string, THREE.Material>();
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
    const list = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
      if (!materials.has(m.uuid)) {
        const c = m.clone() as THREE.MeshStandardMaterial;
        if (c.name === 'Glow') {
          c.emissive = new THREE.Color('#fff1cc');
          c.emissiveIntensity = 4;
          c.toneMapped = false;
        } else if (c.name === 'Glass') {
          c.transparent = true;
          c.opacity = 0.45;
          c.roughness = 0.05;
          c.depthWrite = false;
        } else if (c.name === 'Body') {
          c.envMapIntensity = 1.6;
        }
        materials.set(m.uuid, c);
      }
      return materials.get(m.uuid)!;
    });
    mesh.material = Array.isArray(mesh.material) ? list : list[0];
  });

  const wheels: Wheel[] = [];
  for (const w of CAR_VISUAL.wheelNames) {
    const bone = findNode(scene, w.names);
    if (bone) wheels.push({ bone, spin: w.spin, front: w.front, rest: bone.quaternion.clone() });
  }
  let wheelRadius = 0.38;
  if (wheels.length) {
    const p = new THREE.Vector3();
    wheelRadius = wheels.reduce((sum, w) => sum + w.bone.getWorldPosition(p).y, 0) / wheels.length;
  }
  // Steering happens around world-up expressed in the wheel's parent space.
  const steerAxis = new THREE.Vector3(0, 1, 0);
  const parent = wheels.find((w) => w.front)?.bone.parent;
  if (parent) {
    parent.updateWorldMatrix(true, false);
    steerAxis.transformDirection(new THREE.Matrix4().copy(parent.matrixWorld).invert()).normalize();
  }
  return { size, wheels, steerAxis, wheelRadius };
}

export function Car() {
  const setLoadProgress = useGameStore((s) => s.setLoadProgress);
  const gltf = useLoader(
    GLTFLoader,
    ASSETS.carModel,
    (loader) => {
      loader.setMeshoptDecoder(MeshoptDecoder);
    },
    (e) => {
      const total = e.total || ASSETS.carModelBytes;
      setLoadProgress(Math.min(0.99, e.loaded / total));
    },
  );
  const layout = useMemo(() => prepareModel(gltf.scene), [gltf]);

  const rig = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const leftBeam = useRef<THREE.SpotLight>(null);
  const rightBeam = useRef<THREE.SpotLight>(null);
  const brake = useRef<THREE.MeshBasicMaterial>(null);
  const brakeR = useRef<THREE.MeshBasicMaterial>(null);
  const flames = useRef<THREE.Group>(null);
  const damageMarks = useRef<(THREE.Mesh | null)[]>([]);
  const pose = useRef({ pitch: 0, roll: 0, yaw: 0, steer: 0, spin: 0 });

  const halfL = layout.size.z / 2;
  const blobTex = useMemo(() => createRadialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'), []);
  const flameTex = useMemo(() => createRadialTexture('rgba(190,220,255,1)', 'rgba(255,120,40,0)'), []);
  const brakeTex = useMemo(() => createRadialTexture('rgba(255,60,40,1)', 'rgba(255,0,0,0)'), []);
  useEffect(
    () => () => {
      blobTex.dispose();
      flameTex.dispose();
      brakeTex.dispose();
    },
    [blobTex, flameTex, brakeTex],
  );

  useLayoutEffect(() => {
    game.setCarSize(layout.size.x / 2, halfL);
    for (const beam of [leftBeam.current, rightBeam.current]) {
      if (!beam || !rig.current) continue;
      beam.target.position.set(beam.position.x * 1.4, 0, beam.position.z - WORLD.headlightRange * 0.4);
      rig.current.add(beam.target);
    }
  }, [layout, halfL]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const p = game.player;
    const pp = pose.current;
    if (!rig.current || !body.current) return;

    const accel = p.boosting ? 1 : p.braking ? -1 : 0;
    pp.pitch = damp(pp.pitch, clamp(-accel * CAR_VISUAL.maxPitch, -CAR_VISUAL.maxPitch, CAR_VISUAL.maxPitch), 5, dt);
    pp.roll = damp(pp.roll, clamp(-p.vx * CAR_VISUAL.rollPerLateral, -CAR_VISUAL.maxRoll, CAR_VISUAL.maxRoll), 6, dt);
    pp.yaw = damp(pp.yaw, -p.vx * CAR_VISUAL.yawPerLateral, 8, dt);
    pp.steer = damp(pp.steer, -p.steer * CAR_VISUAL.maxWheelSteer, 12, dt);
    pp.spin = (pp.spin + (p.speed / layout.wheelRadius) * dt) % (Math.PI * 2);
    const wobble = p.shake * CAR_VISUAL.hitWobble * Math.sin(game.time * 40);

    rig.current.position.set(p.x, 0, 0);
    body.current.rotation.set(pp.pitch, pp.yaw + wobble, pp.roll);
    // Flicker during invulnerability.
    body.current.visible = p.invuln <= 0 || Math.floor(game.time * 14) % 2 === 0;
    damageMarks.current.forEach((mark, i) => {
      if (mark) mark.visible = p.damage >= [18, 42, 68][i];
    });

    steerQuat.setFromAxisAngle(layout.steerAxis, pp.steer);
    for (const w of layout.wheels) {
      spinQuat.setFromAxisAngle(SPIN_AXIS, pp.spin * w.spin);
      if (w.front) w.bone.quaternion.copy(steerQuat).multiply(w.rest).multiply(spinQuat);
      else w.bone.quaternion.copy(w.rest).multiply(spinQuat);
    }

    const level = p.braking || game.phase === 'over' ? CAR_VISUAL.brakeLightBraking : CAR_VISUAL.brakeLightIdle;
    for (const m of [brake.current, brakeR.current]) m?.color.setScalar(level);
    if (flames.current) {
      // Scaled to zero rather than hidden so its shader is compiled during warm-up.
      const flicker = p.boosting ? 0.8 + Math.random() * 0.4 : 0;
      flames.current.scale.set(flicker, flicker, flicker);
    }
    const beam = WORLD.headlightIntensity * (p.boosting ? 1.3 : 1);
    if (leftBeam.current) leftBeam.current.intensity = beam;
    if (rightBeam.current) rightBeam.current.intensity = beam;
  });

  const lightY = layout.size.y * CAR_VISUAL.headlightHeight;
  const frontZ = -halfL + 0.4;
  return (
    <group ref={rig}>
      <group ref={body}>
        <primitive object={gltf.scene} />
        {/* Fixed scratch decals appear in stages as the body takes damage. */}
        {[-1, 0, 1].map((side, i) => (
          <mesh
            key={side}
            ref={(mesh) => { damageMarks.current[i] = mesh; }}
            position={[side * 0.24, layout.size.y * 0.46, halfL - 0.16]}
            rotation={[0, 0, side === 0 ? -0.55 : side * 0.55]}
            visible={false}
          >
            <boxGeometry args={[0.035, 0.22, 0.012]} />
            <meshBasicMaterial color="#391b1c" toneMapped={false} />
          </mesh>
        ))}
        {/* Brake lamps: additive glows over the model's tail lights. */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * CAR_VISUAL.brakeLampX, layout.size.y * CAR_VISUAL.brakeLampHeight, halfL + 0.04]}>
            <planeGeometry args={[CAR_VISUAL.brakeLampSize, CAR_VISUAL.brakeLampSize]} />
            <meshBasicMaterial
              ref={side < 0 ? brake : brakeR}
              map={brakeTex}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        ))}
        <group ref={flames} position={[0, 0.3, halfL + 0.05]} scale={0}>
          {[-0.35, 0.35].map((x) => (
            <mesh key={x} position={[x, 0, CAR_VISUAL.nitroFlameLength / 2]} rotation-x={Math.PI / 2}>
              <coneGeometry args={[0.16, CAR_VISUAL.nitroFlameLength, 10, 1, true]} />
              <meshBasicMaterial
                map={flameTex}
                color={new THREE.Color(1.6, 1.4, 2.4)}
                transparent
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      </group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} renderOrder={1}>
        <planeGeometry args={[layout.size.x * CAR_VISUAL.blobShadowScale, layout.size.z * 1.25]} />
        <meshBasicMaterial map={blobTex} transparent depthWrite={false} />
      </mesh>
      <pointLight position={[0, CAR_VISUAL.fillHeight, CAR_VISUAL.fillDistance]} intensity={CAR_VISUAL.fillIntensity} color="#9db4ff" distance={14} decay={2} />
      {[-1, 1].map((side) => (
        <spotLight
          key={side}
          ref={side < 0 ? leftBeam : rightBeam}
          position={[side * CAR_VISUAL.headlightX, lightY, frontZ]}
          color="#fff1d6"
          angle={CAR_VISUAL.headlightAngle}
          penumbra={CAR_VISUAL.headlightPenumbra}
          distance={WORLD.headlightRange}
          decay={1.4}
        />
      ))}
    </group>
  );
}

/** Translucent replay car, advanced by the saved fixed-tick input log. */
export function GhostCar({ simulation }: { simulation: Game }) {
  const gltf = useLoader(GLTFLoader, ASSETS.carModel, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const model = useMemo(() => {
    const clone = cloneSkinned(gltf.scene);
    const materials = new Set<THREE.Material>();
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const ghostMaterial = (source: THREE.Material) => {
        const material = source.clone();
        material.transparent = true;
        material.opacity = 0.32;
        material.depthWrite = false;
        if ('color' in material && material.color instanceof THREE.Color) {
          material.color.lerp(new THREE.Color('#72dfff'), 0.58);
        }
        if (material instanceof THREE.MeshStandardMaterial) {
          material.emissive.set('#36bfff');
          material.emissiveIntensity = 0.55;
        }
        materials.add(material);
        return material;
      };
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(ghostMaterial)
        : ghostMaterial(mesh.material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
    });
    return { clone, materials };
  }, [gltf]);
  const rig = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    simulation.setCarSize(game.player.halfWidth, game.player.halfLength);
    return () => model.materials.forEach((material) => material.dispose());
  }, [model, simulation]);

  useFrame(() => {
    const relativeZ = game.stats.distance - simulation.stats.distance;
    const visible = game.phase === 'playing'
      && simulation.phase === 'playing'
      && relativeZ < ROAD.viewAhead
      && relativeZ > -ROAD.viewBehind;
    if (!rig.current) return;
    rig.current.visible = visible;
    if (visible) rig.current.position.set(simulation.player.x, 0.02, relativeZ);
  });

  return (
    <group ref={rig} visible={false}>
      <primitive object={model.clone} />
    </group>
  );
}
