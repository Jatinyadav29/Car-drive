import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../engine/game';
import { useGameStore } from '../state/store';
import { wireEngineToStore } from './wiring';

describe('engine ↔ store wiring', () => {
  let game: Game;
  let unwire: () => void;
  const store = useGameStore;
  const initial = store.getState();

  beforeEach(() => {
    store.setState(initial, true);
    game = new Game(1);
    unwire = wireEngineToStore(game, store);
  });
  afterEach(() => unwire());

  it('clears stale load state, drives the selected car and prevents swaps during play', () => {
    store.setState({ sceneReady: true, loadProgress: 1, loadError: 'old' });
    store.getState().selectCar('porsche-930-turbo');
    expect(store.getState()).toMatchObject({ sceneReady: false, loadProgress: 0, loadError: null });
    store.getState().setSceneReady();
    store.getState().startRun();
    expect(game.profile.gearbox.ratios).toHaveLength(4);
    store.getState().selectCar('bmw-m4');
    expect(store.getState().selectedCar).toBe('porsche-930-turbo');
    store.getState().pause();
    store.getState().startRun();
    expect(game.profile.gearbox.ratios).toHaveLength(4);
  });

  it('respects reduced motion and drives the car selected in the garage', () => {
    store.setState({ settings: { ...initial.settings, reducedMotion: true } });
    store.getState().toGarage();
    expect(store.getState().spinning).toBe(false);
    store.getState().selectCar('lamborghini-revuelto');
    expect(game.phase).toBe('menu');
    store.getState().setSceneReady();
    store.getState().startRun();
    expect(game.profile.engine.redlineRpm).toBe(9500);
  });

  it('applies store phase actions to the engine', () => {
    store.getState().startRun();
    expect(game.phase).toBe('playing');
    store.getState().pause();
    expect(game.phase).toBe('paused');
    store.getState().resume();
    expect(game.phase).toBe('playing');
    store.getState().pause();
    store.getState().toMenu();
    expect(game.phase).toBe('menu');
  });

  it('keeps the engine in its menu attract mode behind the garage', () => {
    store.getState().toGarage();
    expect(game.phase).toBe('menu');
    game.step(1, { steer: 0, throttle: false, brake: false, nitro: false });
    const t = game.time;
    store.getState().toMenu();
    expect(game.phase).toBe('menu');
    expect(game.time).toBe(t);
    store.getState().toGarage();
    store.getState().startRun();
    expect(game.phase).toBe('playing');
  });

  it('restarts the engine on startRun from paused and from over', () => {
    store.getState().startRun();
    game.stats.distance = 500;
    store.getState().pause();
    store.getState().startRun();
    expect(game.phase).toBe('playing');
    expect(game.stats.distance).toBe(0);

    game.stats.distance = 300;
    store.getState().finishRun(game.stats);
    store.getState().startRun();
    expect(game.stats.distance).toBe(0);
  });

  it('turns the engine gameOver event into finishRun', () => {
    store.getState().startRun();
    game.stats.score = 1234.4;
    game.player.lives = 1;
    game.player.invuln = 0;
    // Drive until the engine ends the run by itself (straight ahead, no input).
    const idle = { steer: 0, throttle: false, brake: false, nitro: false };
    for (let i = 0; i < 20000 && game.phase === 'playing'; i++) game.step(1 / 60, idle);
    expect(game.phase).toBe('over');
    const s = store.getState();
    expect(s.phase).toBe('over');
    expect(s.lastRun?.score).toBe(Math.round(game.stats.score));
  });

  it('applies the gearbox setting to the engine', () => {
    expect(game.shiftMode).toBe('auto');
    store.getState().updateSettings({ transmission: 'manual' });
    expect(game.shiftMode).toBe('manual');
    store.getState().updateSettings({ transmission: 'auto' });
    expect(game.shiftMode).toBe('auto');
  });

  it('stops applying changes once unwired', () => {
    unwire();
    store.getState().startRun();
    expect(game.phase).toBe('menu');
  });
});
