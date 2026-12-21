import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CAMERA, PERFORMANCE, QUALITY, WORLD } from '../config';
import { audio } from '../engine/audio';
import { Game, game } from '../engine/game';
import { InputLog } from '../engine/inputLog';
import { decodeInputBytes, type GhostRecord } from '../engine/ghost';
import { capabilitiesFor } from '../engine/capabilities';
import { input } from '../engine/input';
import { selectTier, useGameStore } from '../state/store';
import { CameraRig } from './CameraRig';
import { Car, GhostCar } from './Car';
import { Effects } from './Effects';
import { Road } from './Road';
import { Rain } from './Rain';
import { Sky } from './Sky';
import { SpeedStreaks } from './SpeedStreaks';
import { Streetlights } from './Streetlights';
import { Traffic } from './Traffic';
import { Trees } from './Trees';

const GL_OPTIONS = { antialias: false, powerPreference: 'high-performance', stencil: false } as const;

/** Advances the simulation before anything else renders this frame. */
function GameLoop({ onGhostReady }: { onGhostReady: (ghost: Game | null) => void }) {
  const ghostRecord = useGameStore((s) => s.ghost);
  const playback = useRef<{ record: GhostRecord; simulation: Game; inputs: InputLog } | null>(null);
  useEffect(() => {
    if (!ghostRecord) {
      playback.current = null;
      onGhostReady(null);
      return;
    }
    const bytes = decodeInputBytes(ghostRecord.inputs);
    if (!bytes || bytes.length === 0) {
      playback.current = null;
      onGhostReady(null);
      return;
    }
    const simulation = new Game(ghostRecord.seed);
    simulation.start(ghostRecord.preset, ghostRecord.mode, ghostRecord.weather, capabilitiesFor(ghostRecord.upgrades));
    playback.current = { record: ghostRecord, simulation, inputs: InputLog.fromSnapshot(bytes) };
    onGhostReady(simulation);
  }, [ghostRecord, onGhostReady]);

  useFrame((_, dt) => {
    game.step(dt, input.sample());
    const run = playback.current;
    if (run) {
      const simulation = run.simulation;
      if (simulation.runTick > game.runTick) {
        simulation.start(run.record.preset, run.record.mode, run.record.weather, capabilitiesFor(run.record.upgrades));
      }
      while (simulation.phase === 'playing' && simulation.runTick < game.runTick) {
        const replayInput = run.inputs.at(simulation.runTick);
        if (!replayInput) {
          simulation.toMenu();
          break;
        }
        simulation.step(PERFORMANCE.simulationStep, replayInput);
      }
    }
    audio.update(game);
  }, -1);
  return null;
}

function Lighting() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.22;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return (
    <>
      <hemisphereLight args={['#2a3b66', '#050608', 0.55]} />
      <directionalLight position={[-30, 40, -60]} intensity={0.35} color={WORLD.moonColor} />
    </>
  );
}

/** Compiles every shader once the car is in, so nothing hitches mid-run. */
function Warmup() {
  const { gl, scene, camera } = useThree();
  const setSceneReady = useGameStore((s) => s.setSceneReady);
  useEffect(() => {
    let cancelled = false;
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setSceneReady();
      });
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, setSceneReady]);
  return null;
}

/** Steps quality down when frames run long (only with Quality: Auto). */
function PerfMonitor() {
  const acc = useRef({ time: 0, frames: 0, warm: 0 });
  const tier = useGameStore(selectTier);
  useEffect(() => {
    acc.current = { time: 0, frames: 0, warm: 0 };
  }, [tier]);
  useFrame((_, dt) => {
    const a = acc.current;
    const { settings, phase, downgradeQuality, sceneReady } = useGameStore.getState();
    if (settings.quality !== 'auto' || phase === 'paused' || !sceneReady || document.hidden) return;
    if (a.warm < PERFORMANCE.warmupSeconds) {
      a.warm += dt;
      return;
    }
    a.time += dt;
    a.frames += 1;
    if (a.time >= PERFORMANCE.sampleSeconds) {
      const avgMs = (a.time / a.frames) * 1000;
      a.time = 0;
      a.frames = 0;
      if (avgMs > PERFORMANCE.downgradeFrameMs) downgradeQuality();
    }
  });
  return null;
}

class ModelErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    useGameStore.getState().setLoadError(error.message || 'Could not load the car model.');
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function GameCanvas() {
  const [ghostSimulation, setGhostSimulation] = useState<Game | null>(null);
  const tier = useGameStore(selectTier);
  const paused = useGameStore((s) => s.phase === 'paused');
  const raining = useGameStore((s) => s.settings.weather === 'rain');
  const reducedMotion = useGameStore((s) => s.settings.reducedMotion);
  const profile = QUALITY[tier];

  useEffect(() => () => audio.dispose(), []);

  return (
    <Canvas
      className="game-canvas"
      dpr={profile.dpr}
      frameloop={paused ? 'demand' : 'always'}
      gl={GL_OPTIONS}
      camera={{ fov: CAMERA.fovBase, near: 0.1, far: 600, position: [0, CAMERA.chase.height, CAMERA.chase.distance] }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        scene.background = new THREE.Color(WORLD.background);
        scene.fog = new THREE.Fog(WORLD.fogColor, WORLD.fogNear, WORLD.fogFar);
      }}
      aria-label="Night highway: the Blue Train Bentley driving through traffic"
      role="img"
    >
      <GameLoop onGhostReady={setGhostSimulation} />
      <CameraRig />
      <Lighting />
      <Sky />
      <Road />
      {raining && !reducedMotion && <Rain />}
      <Streetlights />
      <Trees fraction={profile.treeFraction} />
      <Traffic />
      {profile.streaks && <SpeedStreaks />}
      <ModelErrorBoundary>
        <Suspense fallback={null}>
          <Car />
          {ghostSimulation && <GhostCar simulation={ghostSimulation} />}
          <Warmup />
        </Suspense>
      </ModelErrorBoundary>
      <Effects enabled={profile.bloom || profile.motionBlur} motionBlur={profile.motionBlur} />
      <PerfMonitor />
    </Canvas>
  );
}
