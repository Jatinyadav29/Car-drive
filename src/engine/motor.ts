import { clamp, lerp } from './math';

/**
 * The car's engine (task 2.1). Named "motor" so it isn't confused with the
 * `engine/` folder (the simulation). It turns a throttle position and an
 * engine speed into crank torque. The gearbox (2.2) turns that into wheel
 * force and supplies the rpm while a gear is engaged.
 *
 * Framework-free and allocation-free per step, like the rest of `engine/`.
 */
export interface MotorSpec {
  idleRpm: number;
  redlineRpm: number;
  limiterRpm: number;
  limiterHysteresis: number;
  /** [rpm, N·m] points in rising rpm order. */
  torqueCurve: readonly (readonly [number, number])[];
  frictionIdle: number;
  frictionMax: number;
  inertia: number;
  idleThrottle: number;
  idleBand: number;
  nitroTorque: number;
}

export interface MotorState {
  rpm: number;
  /** Throttle actually applied (0..1): the driver's, raised by the idle controller, 0 while the limiter cuts. */
  throttle: number;
  /** Net crank torque from the last step (N·m). Negative is engine braking. */
  torque: number;
  /** True while the rev limiter is cutting fuel. */
  limiter: boolean;
}

const RAD_PER_SEC_TO_RPM = 60 / (2 * Math.PI);

export function createMotor(spec: MotorSpec): MotorState {
  return { rpm: spec.idleRpm, throttle: 0, torque: 0, limiter: false };
}

/** Full-throttle torque at an engine speed, interpolated from the curve. */
export function torqueAt(spec: MotorSpec, rpm: number): number {
  const curve = spec.torqueCurve;
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [r1, t1] = curve[i];
    if (rpm <= r1) {
      const [r0, t0] = curve[i - 1];
      return lerp(t0, t1, (rpm - r0) / (r1 - r0));
    }
  }
  return curve[curve.length - 1][1];
}

/** Engine-braking torque (positive number) with the throttle closed. */
export function frictionAt(spec: MotorSpec, rpm: number): number {
  const t = clamp((rpm - spec.idleRpm) / (spec.limiterRpm - spec.idleRpm), 0, 1);
  return lerp(spec.frictionIdle, spec.frictionMax, t);
}

/** Power in kW at an engine speed and full throttle. */
export function powerAt(spec: MotorSpec, rpm: number): number {
  return (torqueAt(spec, rpm) * rpm) / RAD_PER_SEC_TO_RPM / 1000;
}

/**
 * Advances the engine by `dt` and returns the net crank torque.
 *
 * - `coupledRpm`: the rpm the drivetrain forces while a gear is engaged
 *   (wheel speed × overall ratio). Below idle the clutch slips, so the engine
 *   holds idle. Pass `null` out of gear (neutral, mid-shift): the engine then
 *   revs freely against its own inertia.
 * - The rev limiter cuts fuel at `limiterRpm` and restores it once revs fall
 *   `limiterHysteresis` below, which gives the familiar bounce off the limiter.
 * - `boostTorque`: extra full-throttle torque (nitro, 2.4). It scales with the
 *   throttle and is cut with the fuel.
 */
export function stepMotor(
  m: MotorState,
  spec: MotorSpec,
  driverThrottle: number,
  coupledRpm: number | null,
  dt: number,
  boostTorque = 0,
): number {
  if (coupledRpm !== null) m.rpm = Math.max(spec.idleRpm, coupledRpm);

  if (m.rpm >= spec.limiterRpm) m.limiter = true;
  else if (m.rpm < spec.limiterRpm - spec.limiterHysteresis) m.limiter = false;

  const idleAssist = clamp((spec.idleRpm - m.rpm) / spec.idleBand, 0, 1) * spec.idleThrottle;
  const throttle = m.limiter ? 0 : Math.max(clamp(driverThrottle, 0, 1), idleAssist);
  m.throttle = throttle;
  m.torque = throttle * (torqueAt(spec, m.rpm) + boostTorque) - (1 - throttle) * frictionAt(spec, m.rpm);

  if (coupledRpm === null) {
    m.rpm = Math.max(0, m.rpm + (m.torque / spec.inertia) * RAD_PER_SEC_TO_RPM * dt);
  }
  return m.torque;
}
