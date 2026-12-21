import { describe, expect, it } from 'vitest';
import { PROFILES, ROSTER, STARTER } from '../config';
import { playerCapabilities } from './capabilities';
import { Game } from './game';

const drive = { steer: 0, throttle: true, brake: false, nitro: false };

describe('car profiles', () => {
  it('covers the roster exactly once', () => {
    expect(Object.keys(PROFILES).sort()).toEqual(ROSTER.map(car => car.id).sort());
  });

  for (const { id } of ROSTER) {
    it(id + ' accelerates, boosts, steers and brakes with its own settings', () => {
      const game = new Game(31);
      game.startCar(id);
      const { engine, gearbox, player } = PROFILES[id];
      expect(game.capabilities).toEqual(playerCapabilities(PROFILES[id]));
      expect(game.traffic.capabilities).toBe(game.capabilities);
      expect(engine.redlineRpm).toBeLessThan(engine.limiterRpm);
      expect(gearbox.upshiftRpm).toBeLessThan(engine.redlineRpm);
      for (let i = 1; i < gearbox.ratios.length; i++) {
        expect(gearbox.ratios[i]).toBeLessThan(gearbox.ratios[i - 1]);
      }
      for (let i = 1; i < engine.torqueCurve.length; i++) {
        expect(engine.torqueCurve[i][0]).toBeGreaterThan(engine.torqueCurve[i - 1][0]);
      }
      game.player.invuln = 120;
      const start = game.player.speed;
      for (let i = 0; i < 3600; i++) game.step(1 / 60, drive);
      const speed = game.player.speed;
      expect(speed).toBeGreaterThan(start);
      expect(speed).toBeGreaterThan(player.throttleSpeed * 0.95);
      expect(speed).toBeLessThanOrEqual(player.throttleSpeed + 0.01);
      expect(game.drivetrain.gear).toBeGreaterThan(1);
      expect(game.drivetrain.gear).toBeLessThanOrEqual(gearbox.ratios.length);
      game.requestLane(1);
      const boost = { ...drive, nitro: true };
      for (let i = 0; i < 150; i++) game.step(1 / 60, boost);
      expect(game.nearestLane(game.player.x)).toBe(2);
      expect(game.player.speed).toBeGreaterThan(speed);
      expect(game.player.speed).toBeLessThanOrEqual(game.capabilities.topSpeed);
      const brake = { ...drive, throttle: false, brake: true };
      for (let i = 0; i < 90; i++) game.step(1 / 60, brake);
      expect(game.player.speed).toBeLessThan(speed);
    });
  }

  it('resets the drivetrain when dropping from eight gears to four and restores starter defaults', () => {
    const game = new Game(31);
    game.startCar('bmw-m4');
    game.drivetrain.gear = 8;
    game.drivetrain.shiftTimer = 0.1;
    game.startCar('porsche-930-turbo');
    expect(game.drivetrain.gear).toBe(1);
    expect(game.drivetrain.shiftTimer).toBe(0);
    game.startCar(STARTER.id);
    expect(game.capabilities).toEqual(playerCapabilities());
  });
});
