import type { Game } from '../engine/game';
import type { useGameStore } from '../state/store';

type GameStore = typeof useGameStore;

/**
 * The one place where the engine and the UI store meet (ADR-003).
 *
 * - Store → engine: phase actions (`startRun`, `pause`, `resume`, `toMenu`, `toGarage`) only change
 *   store state; this subscription applies each change to the engine, synchronously,
 *   before React renders the new phase.
 * - Engine → store: the engine ends a run by itself and emits `gameOver`; that becomes
 *   `finishRun(stats)`.
 *
 * Returns a function that removes both links.
 */
export function wireEngineToStore(game: Game, store: GameStore): () => void {
  const offStore = store.subscribe((s, prev) => {
    if (s.runId !== prev.runId) {
      game.start();
      return;
    }
    if (s.phase === prev.phase) return;
    if (s.phase === 'paused') game.pause();
    else if (s.phase === 'playing' && prev.phase === 'paused') game.resume();
    // The engine keeps its menu attract mode behind the garage, so menu ⇄ garage needs nothing.
    else if (s.phase === 'menu' && prev.phase !== 'garage') game.toMenu();
  });

  const offGame = game.on((event) => {
    if (event.type === 'gameOver') store.getState().finishRun(game.stats);
  });

  return () => {
    offStore();
    offGame();
  };
}
