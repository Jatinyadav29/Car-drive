import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useGameWiring } from './app/useGameWiring';
import { useGameStore } from './state/store';
import { useIsTouch } from './ui/hooks';
import { Hud } from './ui/Hud';
import { GameOver, PauseMenu, StartScreen } from './ui/Screens';
import { TouchControls } from './ui/TouchControls';

// Three.js, R3F and post-processing live in this chunk, loaded after first paint.
const GameCanvas = lazy(() => import('./scene/GameCanvas'));

const START_SCREEN_FONTS = ['700 1em Rajdhani', '600 1em Rajdhani', '400 1em Outfit', '500 1em Outfit'];

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const touch = useIsTouch();
  const surface = useRef<HTMLDivElement>(null);
  const [mountScene, setMountScene] = useState(false);
  useGameWiring(surface);

  // Let the start screen paint in its final fonts before pulling in the 3D engine,
  // so the 3D setup never delays the start screen's text.
  useEffect(() => {
    let cancelled = false;
    let id = 0;
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 120));
    const fonts = START_SCREEN_FONTS.map((f) => document.fonts.load(f).catch(() => []));
    Promise.all(fonts).then(() =>
      // Two frames: one to lay out with the new fonts, one to present it.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!cancelled) id = ric(() => setMountScene(true), { timeout: 1000 });
        }),
      ),
    );
    return () => {
      cancelled = true;
      (window.cancelIdleCallback ?? window.clearTimeout)(id);
    };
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
