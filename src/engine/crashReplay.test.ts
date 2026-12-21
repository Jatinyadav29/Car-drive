import { describe, expect, it } from 'vitest';
import { PERFORMANCE } from '../config';
import { Game } from './game';
import { encodeInputBytes } from './ghost';
import { simulateCrashFrames } from './crashReplay';
import { capabilitiesFor } from './capabilities';

describe('crash replay reconstruction', () => {
  it('reconstructs the final frame from the saved seed, weather, upgrades and inputs', () => {
    const game = new Game(182);
    const upgrades = { engine: 1, nitro: 2, handling: 1 };
    game.start('normal', 'endless', 'rain', capabilitiesFor(upgrades));
    for (let i = 0; i < 90; i++) {
      game.step(PERFORMANCE.simulationStep, {
        steer: i % 60 < 30 ? -1 : 1,
        throttle: i % 2 === 0,
        brake: false,
        nitro: i > 60,
      });
    }
    const record = {
      seed: game.seed,
      preset: 'normal' as const,
      mode: 'endless' as const,
      weather: 'rain' as const,
      upgrades,
      halfWidth: game.player.halfWidth,
      halfLength: game.player.halfLength,
      score: 0,
      inputs: encodeInputBytes(game.inputLog.snapshot()),
    };
    const frames = simulateCrashFrames(record, 30);
    expect(frames).toHaveLength(30);
    expect(frames.at(-1)?.playerX).toBeCloseTo(game.player.x, 8);
    expect(frames.at(-1)?.damage).toBeCloseTo(game.player.damage, 8);
  });

  it('returns no frames for a broken input stream', () => {
    const frames = simulateCrashFrames({
      seed: 1,
      preset: 'normal',
      mode: 'endless',
      weather: 'dry',
      upgrades: { engine: 0, nitro: 0, handling: 0 },
      halfWidth: 1,
      halfLength: 2,
      score: 0,
      inputs: 'bad % bytes',
    });
    expect(frames).toEqual([]);
  });
});
