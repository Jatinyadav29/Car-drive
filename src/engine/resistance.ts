import {
  gearedTopSpeed,
  overallRatio,
  rpmAtSpeed,
  speedAtRpm,
  topGear,
  wheelForce,
  type GearboxSpec,
} from './gearbox';
import { torqueAt, type MotorSpec } from './motor';

/**
 * Road load (task 2.4): air drag and rolling resistance. Together with the
 * drivetrain's force (and engine braking) they set how the car gains and
 * loses speed, and how fast it can go at all. Framework-free and allocation-free.
 */
export interface ResistanceSpec {
  airDensity: number;
  dragArea: number;
  rollingCoeff: number;
  gravity: number;
}

/** Air drag (N) at forward speed `speed` (m/s): ½·ρ·CdA·v². */
export function dragForce(spec: ResistanceSpec, speed: number): number {
  return 0.5 * spec.airDensity * spec.dragArea * speed * Math.abs(speed);
}

/** Rolling resistance (N): constant while moving, none at a standstill. */
export function rollingForce(spec: ResistanceSpec, mass: number, speed: number): number {
  return speed > 0 ? spec.rollingCoeff * mass * spec.gravity : 0;
}

/** Drag plus rolling resistance (N), always slowing the car. */
export function roadLoad(spec: ResistanceSpec, mass: number, speed: number): number {
  return dragForce(spec, speed) + rollingForce(spec, mass, speed);
}

/**
 * The throttle (0..1) that makes the engine exactly balance a load of
 * `force` N at the wheels in `gear` at road speed `speed`: the feed-forward
 * that lets the car hold a cruise speed against drag. 1 if it can't.
 */
export function holdThrottle(
  gearbox: GearboxSpec,
  engine: MotorSpec,
  frictionTorque: number,
  gear: number,
  speed: number,
  force: number,
): number {
  const rpm = Math.max(engine.idleRpm, rpmAtSpeed(gearbox, gear, speed));
  const needed = (force * gearbox.wheelRadius) / (overallRatio(gearbox, gear) * gearbox.efficiency);
  const full = torqueAt(engine, rpm);
  return Math.min(1, Math.max(0, (needed + frictionTorque) / (full + frictionTorque)));
}

/**
 * The fastest the car can go flat out in top gear with `boostTorque` extra
 * crank torque (nitro): where drive force falls to the road load, or the
 * rev limiter, whichever comes first (m/s).
 */
export function terminalSpeed(
  gearbox: GearboxSpec,
  engine: MotorSpec,
  resistance: ResistanceSpec,
  boostTorque = 0,
): number {
  const gear = topGear(gearbox);
  const net = (v: number) =>
    wheelForce(gearbox, gear, torqueAt(engine, rpmAtSpeed(gearbox, gear, v)) + boostTorque) -
    roadLoad(resistance, gearbox.mass, v);
  let hi = gearedTopSpeed(gearbox, engine);
  if (net(hi) >= 0) return hi;
  let lo = speedAtRpm(gearbox, gear, engine.idleRpm);
  if (net(lo) < 0) return lo;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (net(mid) >= 0) lo = mid;
    else hi = mid;
  }
  return lo;
}
