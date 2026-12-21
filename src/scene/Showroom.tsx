import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../state/store';

// Keep the platform and vehicle on a single pivot. The camera never orbits
// through the studio wall. Only manual input needs to cross the UI boundary.
export function Turntable({ children }: { children: ReactNode }) {
  const pivot = useRef<THREE.Group>(null);
  const garage = useGameStore(s => s.phase === 'garage');
  const auto = useRef(0);
  useLayoutEffect(() => {
    auto.current = 0;
    pivot.current!.rotation.y = garage ? -2.23 : 0;
  }, [garage]);
  useFrame((_, dt) => {
    if (!garage || !pivot.current) return;
    const { spinning, rotation } = useGameStore.getState();
    if (spinning) auto.current += Math.min(dt, 0.05) * 0.23;
    pivot.current.rotation.y = -2.23 + auto.current + rotation;
  });
  return <group ref={pivot}>
    {children}
    {garage && <mesh rotation-x={-Math.PI / 2} position-y={-0.004}>
      <ringGeometry args={[3.19, 3.24, 64, 1, 0, 0.72]} />
      <meshBasicMaterial color="#ffb45c" toneMapped={false} />
    </mesh>}
  </group>;
}

// A ribbed cyc wall with a soft pool of light behind the silhouette.
const wall = `
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - vec2(.5, .06)) * vec2(3.4, 1.9);
    float glow = exp(-dot(p,p)*3.);
    float rib = smoothstep(.93, 1., cos(vUv.x * 440.));
    vec3 c = mix(vec3(.006,.009,.017), vec3(.155,.21,.31), glow);
    gl_FragColor = vec4(c*(1.-.21*rib),1.);
    #include <colorspace_fragment>
  }`;

export function Showroom() {
  return <group>
    <hemisphereLight args={['#ebf3ff', '#998775', 1.35]} />
    <directionalLight position={[4, 7, 3]} intensity={2.1} color="#fff2de" />
    <directionalLight position={[-3, 4, -4]} intensity={3.2} color="#b7d7ff" />
    <pointLight position={[0, 4, 0]} intensity={42} distance={11} decay={2} />
    <mesh position={[0, 5.8, -7]}>
      <planeGeometry args={[48, 12]} />
      <shaderMaterial fragmentShader={wall} vertexShader={`
        varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `} />
    </mesh>
    <mesh rotation-x={-Math.PI / 2} position-y={-0.16}>
      <planeGeometry args={[60, 60]} />
      <meshStandardMaterial color="#101622" metalness={0.2} roughness={0.78} envMapIntensity={0.12} />
    </mesh>
    <mesh position-y={-0.085}>
      <cylinderGeometry args={[3.42, 3.46, 0.15, 128]} />
      <meshStandardMaterial color="#252c39" roughness={0.63} metalness={0.32} envMapIntensity={0.38} />
    </mesh>
    {[3.21, 3.39].map(r => <mesh key={r} rotation-x={-Math.PI / 2} position-y={-0.007}>
      <ringGeometry args={[r, r + 0.014, 128]} />
      <meshBasicMaterial color={r > 3.3 ? '#e6ab65' : '#8794aa'} toneMapped={false} />
    </mesh>)}
    {[-1, 1].map(side => <group key={side} position={[side * 5.6, 0, -6.9]}>
      <mesh position-y={1.5}>
        <boxGeometry args={[0.055, 3, 0.06]} />
        <meshBasicMaterial color="#e3eeff" toneMapped={false} />
      </mesh>
      <mesh position={[side * 4, 0.12, 0]}>
        <boxGeometry args={[8, 0.035, 0.06]} />
        <meshBasicMaterial color="#ffb45c" toneMapped={false} />
      </mesh>
    </group>)}
  </group>;
}
