import { afterEach, describe, expect, it } from 'vitest';
import { ENGINE, GEARBOX, kmh, PLAYER, RESISTANCE } from '../config';
import { playerCapabilities } from './capabilities';
import { Game } from './game';
import { createDrivetrain, gearedTopSpeed, rpmAtSpeed, stepDrivetrain, topGear, wheelForce } from './gearbox';
import { createMotor, frictionAt, stepMotor, torqueAt } from './motor';
import { dragForce, holdThrottle, roadLoad, rollingForce, terminalSpeed } from './resistance';
import type { InputState } from './types';

const DT = 1 / 60;
const idle: InputState = { steer: 0, throttle: false, brake: false, nitro: false };
const mass = GEARBOX.mass;

describe('road load', () => {
  it('drag grows with the square of speed', () => {
    expect(dragForce(RESISTANCE, 0)).toBe(0);
    expect(dragForce(RESISTANCE, 40)).toBeCloseTo(4 * dragForce(RESISTANCE, 20));
    expect(dragForce(RESISTANCE, 50)).toBeCloseTo(0.5 * RESISTANCE.airDensity * RESISTANCE.dragArea * 2500);
  });

  it('rolling resistance is constant while moving and zero at a standstill', () => {
    expect(rollingForce(RESISTANCE, mass, 0)).toBe(0);
    expect(rollingForce(RESISTANCE, mass, 5)).toBe(rollingForce(RESISTANCE, mass, 70));
    expect(roadLoad(RESISTANCE, mass, 30)).toBeCloseTo(dragForce(RESISTANCE, 30) + rollingForce(RESISTANCE, mass, 30));
  });

  it('is mild at cruise and dominant near top speed', () => {
    const atCruise = roadLoad(RESISTANCE, mass, PLAYER.cruiseSpeedStart) / mass;
    const atTop = roadLoad(RESISTANCE, mass, PLAYER.nitroSpeed) / mass;
    expect(atCruise).toBeLessThan(0.8);
    expect(atTop).toBeGreaterThan(2.5 * atCruise);
  });
});

describe('hold throttle', () => {
  it('balances the road load exactly in gear', () => {
    for (const [gear, speed] of [[4, kmh(120)], [6, kmh(160)], [6, kmh(230)]] as const) {
      const load = roadLoad(RESISTANCE, mass, speed);
      const rpm = rpmAtSpeed(GEARBOX, gear, speed);
      const throttle = holdThrottle(GEARBOX, ENGINE, frictionAt(ENGINE, rpm), gear, speed, load);
      const m = createMotor(ENGINE);
      const torque = stepMotor(m, ENGINE, throttle, rpm, DT);
      expect(wheelForce(GEARBOX, gear, torque)).toBeCloseTo(load, 0);
    }
  });

  it('is 1 when the engine cannot hold the load', () => {
    expect(holdThrottle(GEARBOX, ENGINE, 50, 6, kmh(100), 1e6)).toBe(1);
  });
});

describe('nitro torque', () => {
  it('adds pull through the gear, more in low gears', () => {
    const pull = (gear: number, speed: number, boost: number) => {
      const d = createDrivetrain(ENGINE);
      d.mode = 'manual';
      d.gear = gear;
      return stepDrivetrain(d, GEARBOX, ENGINE, speed, 1, DT, boost);
    };
    const extra3 = pull(3, kmh(120), ENGINE.nitroTorque) - pull(3, kmh(120), 0);
    const extra6 = pull(6, kmh(220), ENGINE.nitroTorque) - pull(6, kmh(220), 0);
    expect(extra6).toBeGreaterThan(0);
    expect(extra3).toBeGreaterThan(extra6);
  });

  it('is cut with the fuel by the rev limiter', () => {
    const m = createMotor(ENGINE);
    expect(stepMotor(m, ENGINE, 1, ENGINE.limiterRpm + 10, DT, ENGINE.nitroTorque)).toBeLessThan(0);
  });
});

describe('terminal speed', () => {
  const saved = { ...RESISTANCE };
  afterEach(() => Object.assign(RESISTANCE, saved));

  it('is the geared top speed for the default car, above the nitro speed', () => {
    const v = terminalSpeed(GEARBOX, ENGINE, RESISTANCE, ENGINE.nitroTorque);
    expect(v).toBe(gearedTopSpeed(GEARBOX, ENGINE));
    expect(v).toBeGreaterThanOrEqual(PLAYER.nitroSpeed);
    expect(playerCapabilities().topSpeed).toBe(PLAYER.nitroSpeed);
  });

  it('drops where drive force meets drag for a draggy car, and caps the capabilities', () => {
    (RESISTANCE as { dragArea: number }).dragArea = 4;
    const v = terminalSpeed(GEARBOX, ENGINE, RESISTANCE, ENGINE.nitroTorque);
    expect(v).toBeLessThan(PLAYER.nitroSpeed);
    const gear = topGear(GEARBOX);
    const drive = wheelForce(GEARBOX, gear, torqueAt(ENGINE, rpmAtSpeed(GEARBOX, gear, v)) + ENGINE.nitroTorque);
    expect(drive).toBeCloseTo(roadLoad(RESISTANCE, mass, v), 0);
    expect(playerCapabilities().topSpeed).toBeCloseTo(v);
  });
});

describe('the car on the road', () => {
  function run(g: Game, input: InputState, frames: number) {
    for (let i = 0; i < frames; i++) {
      g.step(DT, input);
      g.player.lives = 3;
      for (const o of g.obstacles) o.active = false;
    }
  }

  it('loses speed faster coasting from high speed than from low (drag)', () => {
    const decel = (from: number) => {
      const g = new Game(1);
      g.start();
      g.player.speed = from;
      g.params.cruiseSpeed = kmh(60);
      const before = g.player.speed;
      g.step(DT, idle);
      return (before - g.player.speed) / DT;
    };
    expect(decel(kmh(250))).toBeGreaterThan(decel(kmh(120)) + 1);
    expect(decel(kmh(120))).toBeGreaterThan(PLAYER.liftOffDecel);
  });

  it('holds the cruise speed against drag with part throttle', () => {
    const g = new Game(1);
    g.start();
    run(g, idle, 600);
    const cruise = g.params.cruiseSpeed;
    expect(g.player.speed).toBeCloseTo(cruise, 0);
    expect(g.drivetrain.motor.throttle).toBeGreaterThan(0);
    expect(g.drivetrain.motor.throttle).toBeLessThan(0.5);
  });

  it('reaches the throttle speed and, with nitro, the top speed from cruise', () => {
    const g = new Game(1);
    g.start();
    run(g, { ...idle, throttle: true }, 60 * 8);
    expect(g.player.speed).toBeCloseTo(PLAYER.throttleSpeed, 0);
    g.player.nitro = 1;
    // A full tank is enough to get from the throttle speed to the top speed.
    const tank = Math.ceil((1 / 0.32) * 60);
    let reached = false;
    for (let i = 0; i < tank && g.player.nitro > 0; i++) {
      run(g, { ...idle, nitro: true }, 1);
      if (g.player.speed >= g.capabilities.topSpeed - 0.5) reached = true;
    }
    expect(reached).toBe(true);
  });

  it('never drops below the brake floor by itself', () => {
    const g = new Game(1);
    g.start();
    g.player.speed = g.params.flowSpeed * PLAYER.brakeSpeedOverFlow;
    for (let i = 0; i < 600; i++) {
      run(g, { ...idle, brake: true }, 1);
      // The floor itself creeps up with difficulty, and the car climbs back to it.
      expect(g.player.speed).toBeGreaterThanOrEqual(g.params.flowSpeed * PLAYER.brakeSpeedOverFlow - 0.05);
    }
  });
});
