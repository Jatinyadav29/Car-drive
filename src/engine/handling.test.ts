import { describe, expect, it } from 'vitest';
import { HANDLING } from '../config';
import {
  lateralLag,
  stepBody,
  stepLateral,
  steerResponseAt,
  type HandlingSpec,
  type LateralState,
} from './handling';

const DT = 1 / 60;

describe('handling (2.5)', () => {
  it('steering response is calmer at top speed', () => {
    expect(steerResponseAt(HANDLING, 0, 73)).toBe(HANDLING.steerResponseLow);
    expect(steerResponseAt(HANDLING, 73, 73)).toBe(HANDLING.steerResponseHigh);
    expect(steerResponseAt(HANDLING, 36.5, 73)).toBeCloseTo(
      (HANDLING.steerResponseLow + HANDLING.steerResponseHigh) / 2,
    );
  });

  it('limits lateral acceleration to grip and never overshoots the target', () => {
    const state: LateralState = { vx: 0, slip: 0 };
    const accel = stepLateral(state, HANDLING, 10, 15, 20, DT);
    expect(accel).toBeLessThanOrEqual(10);
    expect(state.vx).toBeGreaterThan(0);
    expect(state.vx).toBeLessThanOrEqual(15);

    for (let i = 0; i < 240; i++) stepLateral(state, HANDLING, 10, 15, 20, DT);
    expect(state.vx).toBeCloseTo(15, 3);
  });

  it('builds slip for a demand beyond grip and recovers it later', () => {
    const state: LateralState = { vx: 0, slip: 0 };
    for (let i = 0; i < 30; i++) stepLateral(state, HANDLING, 10, 15, 20, DT);
    expect(Math.abs(state.slip)).toBeGreaterThan(0.5);

    for (let i = 0; i < 240; i++) stepLateral(state, HANDLING, 10, 0, 20, DT);
    expect(Math.abs(state.slip)).toBeLessThan(0.05);
  });

  it('recovers with less grip after entering a slide', () => {
    const state: LateralState = { vx: 0, slip: 0 };
    for (let i = 0; i < 30; i++) stepLateral(state, HANDLING, 10, -15, 20, DT);
    expect(state.slip).toBeLessThan(-0.5);

    const lowGripAccel = stepLateral(state, HANDLING, 10, 0, 20, DT);
    expect(Math.abs(lowGripAccel)).toBeLessThanOrEqual(10 * (1 - HANDLING.slideGripLoss * 0.5));
  });

  it('body pitch and roll settle toward acceleration targets', () => {
    const body = { pitch: 0, roll: 0, pitchRate: 0, rollRate: 0 };
    for (let i = 0; i < 240; i++) stepBody(body, HANDLING, 8, -12, DT);
    expect(body.pitch).toBeGreaterThan(0);
    expect(body.roll).toBeLessThan(0);
    expect(body.pitch).toBeLessThanOrEqual(HANDLING.maxPitch * 1.5);
    expect(body.roll).toBeGreaterThanOrEqual(-HANDLING.maxRoll * 1.5);
  });

  it('supports a grip-limited and response-limited lane-change lag', () => {
    const unlimited = lateralLag(15, 20, 300);
    expect(unlimited).toBeCloseTo(1 / 20);

    const limited = lateralLag(15, 10, 40);
    expect(limited).toBeGreaterThan(unlimited);
    expect(limited).toBeLessThan(15);
  });

  it('keeps small custom handling specs stable', () => {
    const spec: HandlingSpec = { ...HANDLING, maxPitch: 0.01, maxRoll: 0.01, bodyFrequency: 0.5 };
    const body = { pitch: 0, roll: 0, pitchRate: 0, rollRate: 0 };
    for (let i = 0; i < 600; i++) stepBody(body, spec, 100, -100, DT);
    expect(body.pitch).toBeCloseTo(spec.maxPitch, 3);
    expect(body.roll).toBeCloseTo(-spec.maxRoll, 3);
  });
});
