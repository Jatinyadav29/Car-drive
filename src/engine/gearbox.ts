import { clamp, lerp } from './math';
import { createMotor, stepMotor, type MotorSpec, type MotorState } from './motor';

/**
 * The gearbox and drivetrain (task 2.2). It couples the engine (`motor.ts`)
 * to the wheels: in gear the wheels set the engine's rpm and the engine's
 * torque, multiplied through the gear, pushes the car. During a shift the
 * clutch is open, so the engine revs freely and no force reaches the wheels.
 *
 * Gears are 1-based (1 = first). Framework-free and allocation-free per step.
 */
export interface GearboxSpec {
  ratios: readonly number[];
  finalDrive: number;
  efficiency: number;
  wheelRadius: number;
  mass: number;
  shiftTime: number;
  upshiftRpm: number;
  downshiftRpm: number;
  cruiseUpshiftRpm: number;
  cruiseDownshiftRpm: number;
}

export type ShiftMode = 'auto' | 'manual';

export interface Drivetrain {
  motor: MotorState;
  /** Selected gear (1-based). During a shift this is already the new gear. */
  gear: number;
  /** Time left with the clutch open (s). 0 means the gear is engaged. */
  shiftTimer: number;
  /** +1 for the current or last upshift, -1 for a downshift. */
  shiftDir: -1 | 1;
  mode: ShiftMode;
  /** Forward acceleration the drivetrain gave in the last step (m/s²). Negative is engine braking. */
  accel: number;
}

const RAD_PER_SEC_TO_RPM = 60 / (2 * Math.PI);

export function createDrivetrain(engine: MotorSpec): Drivetrain {
  return { motor: createMotor(engine), gear: 1, shiftTimer: 0, shiftDir: 1, mode: 'auto', accel: 0 };
}

export const topGear = (spec: GearboxSpec) => spec.ratios.length;

/** Gear ratio times final drive. */
export function overallRatio(spec: GearboxSpec, gear: number): number {
  return spec.ratios[gear - 1] * spec.finalDrive;
}

/** Engine rpm with `gear` engaged at road speed `speed` (m/s). */
export function rpmAtSpeed(spec: GearboxSpec, gear: number, speed: number): number {
  return (speed / spec.wheelRadius) * overallRatio(spec, gear) * RAD_PER_SEC_TO_RPM;
}

/** Road speed (m/s) at engine speed `rpm` in `gear`. */
export function speedAtRpm(spec: GearboxSpec, gear: number, rpm: number): number {
  return (rpm / RAD_PER_SEC_TO_RPM / overallRatio(spec, gear)) * spec.wheelRadius;
}

/** Force at the tyres (N) from a crank torque in `gear`. */
export function wheelForce(spec: GearboxSpec, gear: number, crankTorque: number): number {
  return (crankTorque * overallRatio(spec, gear) * spec.efficiency) / spec.wheelRadius;
}

/** The fastest the engine can push the car: top gear at the rev limiter (m/s). */
export function gearedTopSpeed(spec: GearboxSpec, engine: MotorSpec): number {
  return speedAtRpm(spec, topGear(spec), engine.limiterRpm);
}

/**
 * Starts a shift to `gear`. Refused mid-shift, for the gear already
 * selected, or for a gear that doesn't exist. Manual mode (2.3) calls this directly.
 */
export function shiftTo(d: Drivetrain, spec: GearboxSpec, gear: number): boolean {
  if (d.shiftTimer > 0 || gear === d.gear || gear < 1 || gear > topGear(spec)) return false;
  d.shiftDir = gear > d.gear ? 1 : -1;
  d.gear = gear;
  d.shiftTimer = spec.shiftTime;
  return true;
}

/**
 * A driver's shift in manual mode (task 2.3): one gear up (`+1`) or down
 * (`-1`). Besides `shiftTo`'s rules, a downshift that would put the engine
 * past the rev limiter at road speed `speed` is refused (no money shift).
 */
export function manualShift(
  d: Drivetrain,
  spec: GearboxSpec,
  engine: MotorSpec,
  speed: number,
  dir: -1 | 1,
): boolean {
  const gear = d.gear + dir;
  if (dir < 0 && gear >= 1 && rpmAtSpeed(spec, gear, speed) > engine.limiterRpm) return false;
  return shiftTo(d, spec, gear);
}

/** Upshift and downshift rpm for a throttle demand (0 cruising .. 1 flat out). */
export function shiftPoints(spec: GearboxSpec, demand: number): { up: number; down: number } {
  const t = clamp(demand, 0, 1);
  return { up: lerp(spec.cruiseUpshiftRpm, spec.upshiftRpm, t), down: lerp(spec.cruiseDownshiftRpm, spec.downshiftRpm, t) };
}

/**
 * The gear auto mode wants. Upshifts go one gear at a time; a downshift
 * (kickdown, or slowing after a hit) skips straight to the highest gear that
 * puts the engine at or above the downshift point.
 */
export function autoGear(spec: GearboxSpec, gear: number, speed: number, demand: number): number {
  const { up, down } = shiftPoints(spec, demand);
  if (gear < topGear(spec) && rpmAtSpeed(spec, gear, speed) >= up) return gear + 1;
  if (gear > 1 && rpmAtSpeed(spec, gear, speed) < down) {
    for (let g = gear - 1; g > 1; g--) if (rpmAtSpeed(spec, g, speed) >= down) return g;
    return 1;
  }
  return gear;
}

/**
 * Advances the drivetrain by `dt` at road speed `speed` with throttle
 * `demand` (0..1) and `boostTorque` extra crank torque (nitro), and returns
 * the forward acceleration it gives (m/s²). It is negative with the throttle
 * closed (engine braking) or on the limiter, and 0 mid-shift. Road load
 * (drag, rolling) is separate: `engine/resistance.ts`.
 */
export function stepDrivetrain(
  d: Drivetrain,
  spec: GearboxSpec,
  engine: MotorSpec,
  speed: number,
  demand: number,
  dt: number,
  boostTorque = 0,
): number {
  if (d.mode === 'auto') shiftTo(d, spec, autoGear(spec, d.gear, speed, demand));

  if (d.shiftTimer > 0) {
    d.shiftTimer = Math.max(0, d.shiftTimer - dt);
    // Clutch open: lift for an upshift, keep the foot in (a blip) for a downshift.
    stepMotor(d.motor, engine, d.shiftDir > 0 ? 0 : demand, null, dt);
    d.accel = 0;
    return 0;
  }

  const torque = stepMotor(d.motor, engine, demand, rpmAtSpeed(spec, d.gear, speed), dt, boostTorque);
  d.accel = wheelForce(spec, d.gear, torque) / spec.mass;
  return d.accel;
}
