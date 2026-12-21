import { describe, expect, it } from 'vitest';
import { ENGINE } from '../config';
import { createMotor, frictionAt, powerAt, stepMotor, torqueAt, type MotorSpec } from './motor';

const DT = 1 / 60;
const spec: MotorSpec = ENGINE;

/** Runs the engine out of gear for `seconds` at a fixed throttle; returns the rpm trace. */
function freeRev(throttle: number, seconds: number, start = spec.idleRpm) {
  const m = createMotor(spec);
  m.rpm = start;
  const trace: number[] = [];
  for (let t = 0; t < seconds; t += DT) {
    stepMotor(m, spec, throttle, null, DT);
    trace.push(m.rpm);
  }
  return { m, trace };
}

describe('engine config', () => {
  it('orders idle < redline < limiter, with the fuel-back point above redline', () => {
    expect(ENGINE.idleRpm).toBeLessThan(ENGINE.redlineRpm);
    expect(ENGINE.redlineRpm).toBeLessThan(ENGINE.limiterRpm);
    expect(ENGINE.limiterRpm - ENGINE.limiterHysteresis).toBeGreaterThan(ENGINE.idleRpm);
  });

  it('has a torque curve in rising rpm order with positive torque', () => {
    const c = ENGINE.torqueCurve;
    for (let i = 1; i < c.length; i++) expect(c[i][0]).toBeGreaterThan(c[i - 1][0]);
    for (const [, nm] of c) expect(nm).toBeGreaterThan(0);
  });
});

describe('torque curve', () => {
  it('hits the curve points and interpolates between them', () => {
    for (const [rpm, nm] of ENGINE.torqueCurve) expect(torqueAt(spec, rpm)).toBeCloseTo(nm);
    expect(torqueAt(spec, 1250)).toBeCloseTo((430 + 620) / 2);
  });

  it('is flat beyond the ends', () => {
    const c = ENGINE.torqueCurve;
    expect(torqueAt(spec, 0)).toBe(c[0][1]);
    expect(torqueAt(spec, 20000)).toBe(c[c.length - 1][1]);
  });

  it('peaks in power near the top of the rev range', () => {
    let peakRpm = 0;
    for (let rpm = spec.idleRpm; rpm <= spec.limiterRpm; rpm += 50) {
      if (powerAt(spec, rpm) > powerAt(spec, peakRpm)) peakRpm = rpm;
    }
    expect(peakRpm).toBeGreaterThan(5000);
    expect(powerAt(spec, peakRpm)).toBeGreaterThan(400);
  });

  it('brakes harder at high rpm', () => {
    expect(frictionAt(spec, spec.idleRpm)).toBe(spec.frictionIdle);
    expect(frictionAt(spec, spec.limiterRpm)).toBe(spec.frictionMax);
    expect(frictionAt(spec, 4000)).toBeGreaterThan(frictionAt(spec, 2000));
  });
});

describe('free-revving (out of gear)', () => {
  it('holds idle with the throttle closed, from a stall or from high revs', () => {
    expect(Math.abs(freeRev(0, 5, 0).m.rpm - spec.idleRpm)).toBeLessThan(50);
    expect(Math.abs(freeRev(0, 10, 6000).m.rpm - spec.idleRpm)).toBeLessThan(50);
  });

  it('revs up under throttle and falls back on lift-off', () => {
    const { m } = freeRev(1, 0.2);
    expect(m.rpm).toBeGreaterThan(2000);
    const before = m.rpm;
    stepMotor(m, spec, 0, null, DT);
    expect(m.torque).toBeLessThan(0);
    expect(m.rpm).toBeLessThan(before);
  });

  it('bounces off the rev limiter instead of passing it', () => {
    const { trace } = freeRev(1, 3);
    const settled = trace.slice(60);
    expect(Math.max(...settled)).toBeLessThan(spec.limiterRpm + 300);
    expect(Math.min(...settled)).toBeGreaterThan(spec.limiterRpm - spec.limiterHysteresis - 300);
    // It actually bounces: rpm goes both ways while the throttle is pinned.
    let falls = 0;
    for (let i = 1; i < settled.length; i++) if (settled[i] < settled[i - 1]) falls++;
    expect(falls).toBeGreaterThan(5);
  });

  it('is deterministic', () => {
    expect(freeRev(0.7, 2).trace).toEqual(freeRev(0.7, 2).trace);
  });
});

describe('in gear (rpm set by the wheels)', () => {
  it('follows the drivetrain rpm and gives full-curve torque at full throttle', () => {
    const m = createMotor(spec);
    const torque = stepMotor(m, spec, 1, 3000, DT);
    expect(m.rpm).toBe(3000);
    expect(torque).toBeCloseTo(torqueAt(spec, 3000));
  });

  it('holds idle when the wheels turn too slowly (slipping clutch)', () => {
    const m = createMotor(spec);
    stepMotor(m, spec, 0.4, 200, DT);
    expect(m.rpm).toBe(spec.idleRpm);
    expect(m.torque).toBeGreaterThan(0);
  });

  it('engine-brakes with the throttle closed above idle', () => {
    const m = createMotor(spec);
    expect(stepMotor(m, spec, 0, 4000, DT)).toBeCloseTo(-frictionAt(spec, 4000));
  });

  it('cuts drive at the limiter and restores it below the hysteresis band', () => {
    const m = createMotor(spec);
    expect(stepMotor(m, spec, 1, spec.limiterRpm + 10, DT)).toBeLessThan(0);
    expect(m.limiter).toBe(true);
    // Still inside the band: fuel stays cut.
    stepMotor(m, spec, 1, spec.limiterRpm - spec.limiterHysteresis + 10, DT);
    expect(m.limiter).toBe(true);
    // Below the band: full torque again.
    const rpm = spec.limiterRpm - spec.limiterHysteresis - 10;
    expect(stepMotor(m, spec, 1, rpm, DT)).toBeCloseTo(torqueAt(spec, rpm));
    expect(m.limiter).toBe(false);
  });
});
