import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { SCENERY, WORLD } from '../config';
import { game } from '../engine/game';
import { createMoonTexture, createSkylineTexture } from './textures';

const SKY_RADIUS = 450;
const MOON_DIRECTION = new THREE.Vector3(-0.45, 0.32, -1).normalize();
const MOON_DISTANCE = 400;
const MOON_SIZE = 14;

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

// Night gradient, a warm city glow on the horizon and hashed twinkling stars.
const fragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vDir;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    float h = vDir.y;
    vec3 zenith = vec3(0.004, 0.008, 0.025);
    vec3 horizon = vec3(0.03, 0.045, 0.1);
    vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, h));
    float glow = exp(-max(h, 0.0) * 14.0) * smoothstep(-0.1, 0.02, h);
    col += vec3(0.16, 0.08, 0.04) * glow;
    vec3 cell = floor(vDir * 260.0);
    float star = step(0.9965, hash(cell)) * smoothstep(0.04, 0.25, h);
    float twinkle = 0.6 + 0.4 * sin(uTime * (1.5 + hash(cell + 1.0) * 3.0) + hash(cell) * 40.0);
    col += vec3(0.85, 0.9, 1.0) * star * twinkle;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Sky dome, moon and a lit city skyline on the horizon. */
export function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader,
        fragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  );
  const moonTex = useMemo(() => createMoonTexture(), []);
  const skylineTex = useMemo(() => {
    const t = createSkylineTexture();
    t.repeat.set(3, 1);
    return t;
  }, []);

  useEffect(
    () => () => {
      material.dispose();
      moonTex.dispose();
      skylineTex.dispose();
    },
    [material, moonTex, skylineTex],
  );

  const skyGroup = useMemo(() => new THREE.Group(), []);
  const moonPos = useMemo(() => MOON_DIRECTION.clone().multiplyScalar(MOON_DISTANCE), []);

  useFrame(({ camera }) => {
    material.uniforms.uTime.value = game.time;
    // Sky and horizon follow the camera so they never get closer.
    skyGroup.position.set(camera.position.x, 0, camera.position.z);
  });

  return (
    <primitive object={skyGroup}>
      <mesh material={material} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[SKY_RADIUS, 32, 16]} />
      </mesh>
      <sprite position={moonPos} scale={[MOON_SIZE, MOON_SIZE, 1]} renderOrder={-9}>
        <spriteMaterial map={moonTex} color={WORLD.moonColor} transparent depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <mesh position={[0, SCENERY.skylineHeight / 2 - 4, 0]} renderOrder={-8}>
        <cylinderGeometry args={[SCENERY.skylineRadius, SCENERY.skylineRadius, SCENERY.skylineHeight, 64, 1, true]} />
        <meshBasicMaterial map={skylineTex} side={THREE.BackSide} transparent fog={false} depthWrite={false} />
      </mesh>
    </primitive>
  );
}
