import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { showroomPaint } from './showroomPaint';
import { disposeCar, loadCar, preloadNext } from './carAssets';
import { type CarId, getCar, CAR_VISUAL, WORLD } from '../config';
import { Game, game } from '../engine/game';
import { clamp, damp } from '../engine/math';
import { useGameStore } from '../state/store';
import { createRadialTexture } from './textures';
import { decodeInputBytes, type GhostRecord } from '../engine/ghost';
import { InputLog } from '../engine/inputLog';
import { capabilitiesFor } from '../engine/capabilities';
import { PERFORMANCE } from '../config';

interface Wheel {
  bone: THREE.Object3D;
  contact: THREE.Vector3;
  spin: number;
  angle?: number;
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
const AXLE = new THREE.Vector3(1, 0, 0);
const SPIN_AXIS = new THREE.Vector3(0, 1, 0);
const steerQuat = new THREE.Quaternion();
const spinQuat = new THREE.Quaternion();

/** Measured layout of the normalised model. */
interface Layout {
  size: THREE.Vector3;
  wheels: Wheel[];
  steerAxis: THREE.Vector3;
  spinAxis: THREE.Vector3;
}

function prepareModel(scene: THREE.Object3D, id: CarId): Layout {
  const car = getCar(id);
  if (car) {
    // Converted assets have their nose at +Z. The road advances toward -Z.
    scene.rotation.y = Math.PI;
    scene.updateMatrixWorld(true);
    const wheels = car.wheels.map(({ node, front, radius }) => {
      const bone = scene.getObjectByName(node);
      if (!bone) throw new Error(`Missing ${node} on ${id}`);
      return { bone, front, contact: bone.getWorldPosition(new THREE.Vector3()).setY(0.012), rest: bone.quaternion.clone(), spin: 1 / radius };
    });
    return {
      size: new THREE.Vector3(car.size.width, car.size.height, car.size.length),
      wheels, steerAxis: new THREE.Vector3(0, 1, 0), spinAxis: AXLE,
    };
  }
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
        const c = m as THREE.MeshStandardMaterial;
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
    if (bone) wheels.push({ bone, contact: bone.getWorldPosition(new THREE.Vector3()).setY(0.012), spin: w.spin, front: w.front, rest: bone.quaternion.clone() });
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
  for (const wheel of wheels) wheel.spin /= wheelRadius;
  return { size, wheels, steerAxis, spinAxis: SPIN_AXIS };
}

interface Model {
  scene: THREE.Group;
  layout: Layout;
}

export function Car({ id }: { id: CarId }) {
  const [model, setModel] = useState<Model | null>(null);
  useEffect(() => {
    let cancelled = false;
    let owned: THREE.Group | undefined;
    const active = () => !cancelled && useGameStore.getState().selectedCar === id;
    void loadCar(id, fraction => {
      if (active()) useGameStore.getState().setLoadProgress(fraction);
    }).then(scene => {
      if (!active()) return disposeCar(scene);
      owned = scene;
      setModel({ scene, layout: prepareModel(scene, id) });
    }).catch(error => {
      if (owned) disposeCar(owned);
      owned = undefined;
      if (active()) useGameStore.getState().setLoadError(String(error));
    });
    return () => {
      cancelled = true;
      if (owned) disposeCar(owned);
    };
  }, [id]);
  return model ? <CarRig model={model} id={id} /> : null;
}

export function GhostPlayback() {
  const record = useGameStore((s) => s.ghost);
  const playback = useRef<{ record: GhostRecord; sim: Game; inputs: InputLog } | null>(null);
  useEffect(() => {
    if (!record) { playback.current = null; return; }
    const bytes = decodeInputBytes(record.inputs);
    if (!bytes?.length) { playback.current = null; return; }
    const sim = new Game(record.seed);
    if (record.car) sim.startCar(record.car);
    sim.start(record.preset, record.mode, record.weather, capabilitiesFor(record.upgrades, sim.profile));
    playback.current = { record, sim, inputs: InputLog.fromSnapshot(bytes) };
  }, [record]);
  const rig = useRef<THREE.Group>(null);
  useFrame(() => {
    const run = playback.current;
    if (!run || !rig.current) return;
    while (run.sim.runTick < game.runTick) {
      const frame = run.inputs.at(run.sim.runTick);
      if (!frame) break;
      run.sim.step(PERFORMANCE.simulationStep, frame);
    }
    rig.current.position.x = run.sim.player.x;
    rig.current.visible = game.phase === 'playing';
  });
  return <group ref={rig} position={[0, 0.03, 0]}>
    <mesh>
      <boxGeometry args={[1.9, 0.55, 4.3]} />
      <meshBasicMaterial color="#8ce8ff" transparent opacity={0.32} depthWrite={false} />
    </mesh>
    <mesh position={[0, 0.42, -0.05]}>
      <boxGeometry args={[1.45, 0.42, 1.8]} />
      <meshBasicMaterial color="#a6f0ff" transparent opacity={0.2} depthWrite={false} />
    </mesh>
  </group>;
}

function CarRig({ model, id }: { model: Model; id: CarId }) {
  const { layout } = model;
  const garage = useGameStore(s => s.phase === 'garage');
  const color = useGameStore(s => s.paints[id]);
  useLayoutEffect(() => {
    if (garage || color) return showroomPaint(model.scene, id, color, garage);
  }, [model, garage, id, color]);
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let cancelled = false;
    void gl.compileAsync(scene, camera).catch(() => undefined).then(() => {
      if (cancelled || useGameStore.getState().selectedCar !== id) return;
      useGameStore.getState().setSceneReady();
      preloadNext(id);
    });
    return () => { cancelled = true; };
  }, [gl, scene, camera, id]);

  const rig = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const leftBeam = useRef<THREE.SpotLight>(null);
  const rightBeam = useRef<THREE.SpotLight>(null);
  const brake = useRef<THREE.MeshBasicMaterial>(null);
  const brakeR = useRef<THREE.MeshBasicMaterial>(null);
  const flames = useRef<THREE.Group>(null);
  const pose = useRef({ yaw: 0, steer: 0 });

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

    if (garage) {
      rig.current.position.set(0, 0, 0);
      body.current.rotation.set(0, 0, 0);
      body.current.visible = true;
      for (const w of layout.wheels) w.bone.quaternion.copy(w.rest);
      if (flames.current) flames.current.scale.setScalar(0);
      return;
    }

    // Pitch and roll are simulated (2.5); the yaw follows the sideways speed, plus the tail stepping out in a slide.
    const speedFrac = clamp(p.speed / game.capabilities.topSpeed, 0, 1);
    pp.yaw = damp(pp.yaw, -p.vx * CAR_VISUAL.yawPerLateral - p.slip * CAR_VISUAL.slipYaw, 8, dt);
    const wheelMax = CAR_VISUAL.maxWheelSteer * (1 - (1 - CAR_VISUAL.wheelSteerAtTop) * speedFrac);
    pp.steer = damp(pp.steer, -p.steer * wheelMax, 12, dt);
    const wobble = p.shake * CAR_VISUAL.hitWobble * Math.sin(game.time * 40);

    rig.current.position.set(p.x, 0, 0);
    body.current.rotation.set(p.body.pitch, pp.yaw + wobble, p.body.roll);
    // Flicker during invulnerability.
    body.current.visible = p.invuln <= 0 || Math.floor(game.time * 14) % 2 === 0;

    steerQuat.setFromAxisAngle(layout.steerAxis, pp.steer);
    for (const w of layout.wheels) {
      w.angle = ((w.angle ?? 0) + p.speed * dt * w.spin) % (2 * Math.PI);
      spinQuat.setFromAxisAngle(layout.spinAxis, w.angle);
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

  const lamps = getCar(id)?.rearLamp;
  const lampX = lamps?.[0] ?? CAR_VISUAL.brakeLampX;
  const lampY = lamps?.[1] ?? layout.size.y * CAR_VISUAL.brakeLampHeight;
  const lightY = layout.size.y * CAR_VISUAL.headlightHeight;
  const frontZ = -halfL + 0.4;
  return (
    <group ref={rig}>
      <group ref={body}>
        <primitive object={model.scene} />
        <group visible={!garage}>
          {/* Brake lamps: additive glows over the model's tail lights. */}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * lampX, lampY, halfL + 0.04]}>
              <planeGeometry args={[CAR_VISUAL.brakeLampSize, CAR_VISUAL.brakeLampSize * (lamps ? 0.5 : 1)]} />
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
      </group>
      {garage && layout.wheels.map(w => (
        <mesh key={w.bone.uuid} position={w.contact} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.85, 1.25]} />
          <meshBasicMaterial map={blobTex} transparent depthWrite={false} />
        </mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} renderOrder={1}>
        <planeGeometry args={[layout.size.x * CAR_VISUAL.blobShadowScale, layout.size.z * 1.25]} />
        <meshBasicMaterial map={blobTex} transparent depthWrite={false} />
      </mesh>
      <group visible={!garage}>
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
    </group>
  );
}
