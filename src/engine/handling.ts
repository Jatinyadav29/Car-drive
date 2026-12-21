import { clamp, lerp } from './math';

/**
 * Handling (task 2.5): speed-sensitive steering, tyre grip and slide, and
 * the body's pitch and roll on its suspension. Framework-free and
 * allocation-free, like the rest of the simulation.
 */
export interface HandlingSpec {
  steerResponseLow: number;
  steerResponseHigh: number;
  lateralGrip: number;
  slideRange: number;
  slideGripLoss: number;
  slipRise: number;
  slipRecovery: number;
  pitchPerAccel: number;
  maxPitch: number;
  rollPerAccel: number;
  maxRoll: number;
  bodyFrequency: number;
  bodyDamping: number;
}

/** The sideways state of the car. `slip` is signed: the direction the tyres are being pushed (-1..1). */
export interface LateralState {
  vx: number;
  slip: number;
}

/** Body attitude on the suspension (rad, rad/s). Pitch > 0 is nose up; roll > 0 leans left. */
export interface BodyState {
  pitch: number;
  roll: number;
  pitchRate: number;
  rollRate: number;
}

export const createBody = (): BodyState => ({ pitch: 0, roll: 0, pitchRate: 0, rollRate: 0 });

/** How quickly sideways speed follows the steering (1/s) at `speed`: falls linearly up to `topSpeed`. */
export function steerResponseAt(spec: HandlingSpec, speed: number, topSpeed: number): number {
  return lerp(spec.steerResponseLow, spec.steerResponseHigh, clamp(speed / topSpeed, 0, 1));
}

/**
 * Moves the car's sideways speed towards `targetVx` for one step and returns
 * the sideways acceleration it used (m/s²). The tyres give at most
 * `grip` (less while sliding); asking for more builds slip.
 */
export function stepLateral(
  state: LateralState,
  spec: HandlingSpec,
  grip: number,
  targetVx: number,
  response: number,
  dt: number,
): number {
  const demand = (targetVx - state.vx) * response;
  const available = grip * (1 - spec.slideGripLoss * Math.abs(state.slip));
  // Never overshoot the target in one step, however big dt is.
  const maxStep = Math.abs(targetVx - state.vx) / dt;
  const accel = clamp(demand, -Math.min(available, maxStep), Math.min(available, maxStep));
  state.vx += accel * dt;

  const excess = clamp((Math.abs(demand) / grip - 1) / spec.slideRange, 0, 1);
  const slipTarget = excess * Math.sign(demand);
  // Builds quickly; recovers more slowly once the demand drops back under the grip.
  const rate = Math.abs(slipTarget) > Math.abs(state.slip) ? spec.slipRise : spec.slipRecovery;
  state.slip += (slipTarget - state.slip) * (1 - Math.exp(-rate * dt));
  return accel;
}

/**
 * Pitch and roll on the suspension for one step, as a damped spring towards
 * the lean that the forward (`ax`) and sideways (`ay`) accelerations call
 * for: squat under power, dive under braking, lean away from a turn.
 */
export function stepBody(body: BodyState, spec: HandlingSpec, ax: number, ay: number, dt: number) {
  const w = 2 * Math.PI * spec.bodyFrequency;
  const c = 2 * spec.bodyDamping * w;
  const pitchTarget = clamp(ax * spec.pitchPerAccel, -spec.maxPitch, spec.maxPitch);
  const rollTarget = clamp(ay * spec.rollPerAccel, -spec.maxRoll, spec.maxRoll);
  // Semi-implicit Euler: stable at the clamped frame times the game uses.
  body.pitchRate += (w * w * (pitchTarget - body.pitch) - c * body.pitchRate) * dt;
  body.rollRate += (w * w * (rollTarget - body.roll) - c * body.rollRate) * dt;
  body.pitch = clamp(body.pitch + body.pitchRate * dt, -spec.maxPitch * 1.5, spec.maxPitch * 1.5);
  body.roll = clamp(body.roll + body.rollRate * dt, -spec.maxRoll * 1.5, spec.maxRoll * 1.5);
}

/**
 * How far behind an instant change of sideways speed the car ends up (s),
 * when it starts a lane change from straight: the steering lag `1/response`,
 * longer if the grip caps the first part of the change. Distance covered
 * sideways in time t is about `vMax·(t − lag)`.
 */
export function lateralLag(vMax: number, response: number, grip: number): number {
  if (grip >= vMax * response) return 1 / response;
  // Grip-limited at first (constant acceleration), then the usual exponential approach.
  const t1 = vMax / grip - 1 / response;
  return (vMax * t1 - (grip * t1 * t1) / 2 + grip / (response * response)) / vMax;
}
