import type { Game } from '../engine/game';
import { mountFpsMeter } from './fps';
import { mountPanel } from './panel';

/**
 * Dev tools (task 1.4): the lil-gui config panel and the FPS meter.
 * Loaded only through a dynamic import in main.tsx, so lil-gui stays out of the entry
 * bundle and is never fetched by a normal visit.
 */
export function mountDebugTools(game: Game): () => void {
  const offFps = mountFpsMeter(game);
  const offPanel = mountPanel(game);
  return () => {
    offPanel();
    offFps();
  };
}
