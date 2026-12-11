import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { audio } from './engine/audio';
import { game } from './engine/game';
import { input, type InputAction } from './engine/input';
import { useGameStore } from './state/store';
import { useIsTouch } from './ui/hooks';
import { Hud } from './ui/Hud';
import { GameOver, PauseMenu, StartScreen } from './ui/Screens';
import { TouchControls } from './ui/TouchControls';

// Three.js, R3F and post-processing live in this chunk, loaded after first paint.
const GameCanvas = lazy(() => import('./scene/GameCanvas'));

function useGameWiring(surface: React.RefObject<HTMLDivElement | null>) {
  const muted = useGameStore((s) => s.settings.muted);

  // Input → actions.
  useEffect(() => {
    if (!surface.current) return;
    const detach = input.attach(surface.current);
    const offAction = input.onAction((action: InputAction) => {
      const s = useGameStore.getState();
      switch (action) {
        case 'pause':
          if (s.phase === 'playing' || s.phase === 'paused') s.togglePause();
          break;
        case 'mute':
          s.updateSettings({ muted: !s.settings.muted });
          break;
        case 'camera':
          s.updateSettings({ camera: s.settings.camera === 'chase' ? 'hood' : 'chase' });
          break;
        case 'confirm':
          if (s.phase === 'menu' && s.sceneReady) s.startRun();
          else if (s.phase === 'over') s.startRun();
          else if (s.phase === 'paused') s.resume();
          break;
        case 'restart':
          if (s.phase === 'over' || s.phase === 'paused') s.startRun();
          break;
        case 'laneLeft':
          game.requestLane(-1);
          break;
        case 'laneRight':
          game.requestLane(1);
          break;
      }
    });
    return () => {
      offAction();
      detach();
    };
  }, [surface]);

  // Audio: unlock on the first gesture, route game events, follow pause/visibility.
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.setMuted(useGameStore.getState().settings.muted);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    const offEvents = game.on((e) => audio.onEvent(e));
    const offPhase = useGameStore.subscribe((s, prev) => {
      if (s.phase === prev.phase) return;
      if (s.phase === 'paused') audio.suspend();
      else if (!document.hidden) audio.resume();
      if (s.phase !== 'playing') input.clear();
    });
    const onVisibility = () => {
      if (document.hidden) {
        useGameStore.getState().pause();
        audio.suspend();
        input.clear();
      } else if (useGameStore.getState().phase !== 'paused') {
        audio.resume();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', onVisibility);
      offEvents();
      offPhase();
    };
  }, []);

  useEffect(() => audio.setMuted(muted), [muted]);
}

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const touch = useIsTouch();
  const surface = useRef<HTMLDivElement>(null);
  const [mountScene, setMountScene] = useState(false);
  useGameWiring(surface);

  // Let the start screen paint before pulling in the 3D engine.
  useEffect(() => {
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 120));
    const id = ric(() => setMountScene(true));
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(id);
  }, []);

  const inRun = phase === 'playing' || phase === 'paused' || phase === 'over';

  return (
    <div className={`app phase-${phase}`} ref={surface}>
      <div className="canvas-host">
        {mountScene && (
          <Suspense fallback={null}>
            <GameCanvas />
          </Suspense>
        )}
      </div>
      {inRun && <Hud />}
      {phase === 'playing' && touch && <TouchControls />}
      {phase === 'menu' && <StartScreen />}
      {phase === 'paused' && <PauseMenu />}
      {phase === 'over' && <GameOver />}
    </div>
  );
}
