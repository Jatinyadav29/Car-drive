import { useEffect } from 'react';
import { audio } from '../engine/audio';
import { game } from '../engine/game';
import { input, type InputAction } from '../engine/input';
import { useGameStore } from '../state/store';
import { wireEngineToStore } from './wiring';

/**
 * Connects the engine singletons to the app for as long as the app is mounted:
 * engine ↔ store, input → actions, and audio unlock / events / pause / visibility.
 * `surface` is the element that receives swipes and taps.
 */
export function useGameWiring(surface: React.RefObject<HTMLDivElement | null>) {
  const muted = useGameStore((s) => s.settings.muted);

  // Engine ↔ store.
  useEffect(() => wireEngineToStore(game, useGameStore), []);

  // Input → actions.
  useEffect(() => {
    if (!surface.current) return;
    const detach = input.attach(surface.current);
    const offAction = input.onAction((action: InputAction) => {
      const s = useGameStore.getState();
      switch (action) {
        case 'pause':
          if (s.phase === 'playing' || s.phase === 'paused') s.togglePause();
          else if (s.phase === 'garage') s.toMenu();
          break;
        case 'mute':
          s.updateSettings({ muted: !s.settings.muted });
          break;
        case 'camera':
          s.updateSettings({ camera: s.settings.camera === 'chase' ? 'hood' : 'chase' });
          break;
        case 'confirm':
          if ((s.phase === 'menu' || s.phase === 'garage') && s.sceneReady) s.startRun();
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
        case 'shiftUp':
          game.requestShift(1);
          break;
        case 'shiftDown':
          game.requestShift(-1);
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
