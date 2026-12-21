import type { Game } from '../engine/game';
import type { useGameStore } from '../state/store';
import { encodeInputBytes } from '../engine/ghost';
import { capabilitiesFor } from '../engine/capabilities';

type GameStore = typeof useGameStore;

/**
 * The one place where the engine and the UI store meet (ADR-003).
 *
 * - Store → engine: phase actions (`startRun`, `pause`, `resume`, `toMenu`, `toGarage`) only change
 *   store state; this subscription applies each change to the engine, synchronously,
 *   before React renders the new phase.
 * - Store → engine: `settings.transmission` sets `game.shiftMode`.
 * - Engine → store: the engine ends a run by itself and emits `gameOver`; that becomes
 *   `finishRun(stats)`.
 *
 * Returns a function that removes both links.
 */
export function wireEngineToStore(game: Game, store: GameStore): () => void {
  game.shiftMode = store.getState().settings.transmission;
  const offStore = store.subscribe((s, prev) => {
    // The gearbox setting can change mid-run (pause → settings); it applies on the next step.
    game.shiftMode = s.settings.transmission;
    if (s.runId !== prev.runId) {
      game.startCar(s.selectedCar);
      game.start(s.settings.difficulty, s.settings.mode, s.settings.weather, capabilitiesFor(s.upgrades, game.profile));
      return;
    }
    if (s.phase === prev.phase) return;
    if (s.phase === 'paused') game.pause();
    else if (s.phase === 'playing' && prev.phase === 'paused') game.resume();
    // The engine keeps its menu attract mode behind the garage, so menu ⇄ garage needs nothing.
    else if (s.phase === 'menu' && prev.phase !== 'garage') game.toMenu();
  });

  const offGame = game.on((event) => {
    if (event.type === 'gameOver') {
      const state = store.getState();
      store.getState().finishRun(game.stats, {
        seed: game.seed,
        car: state.selectedCar,
        preset: state.settings.difficulty,
        mode: state.settings.mode,
        weather: state.settings.weather,
        upgrades: state.upgrades,
        halfWidth: game.player.halfWidth,
        halfLength: game.player.halfLength,
        score: game.stats.score,
        inputs: encodeInputBytes(game.inputLog.snapshot()),
      });
    }
  });

  return () => {
    offStore();
    offGame();
  };
}
