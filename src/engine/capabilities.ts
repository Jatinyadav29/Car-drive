import { ENGINE, GEARBOX, PLAYER } from '../config';
import { gearedTopSpeed } from './gearbox';
import { clamp, lerp } from './math';

/**
 * What the player's car can physically do (ADR-008). The spawner sizes its
 * gaps from this, so the "always a reachable free lane" guarantee follows
 * the car that is actually driving: per-car stats (3.1), gears (M2),
 * upgrades (6.6) and difficulty presets (M5) all feed in through here.
 */
export interface CarCapabilities {
  /** Highest forward speed the car can reach (m/s), nitro included. */
  topSpeed: number;
  /** Max sideways speed at standstill and at `topSpeed` (m/s). */
  lateralSpeedLow: number;
  lateralSpeedHigh: number;
  /** Lowest speed the brake holds, as a multiple of traffic flow speed. Must be > 1. */
  minSpeedOverFlow: number;
}

/**
 * The capabilities of the current (single) player car, read from `PLAYER`,
 * `ENGINE` and `GEARBOX`. Top speed is the nitro target, or lower if the
 * gearing hits the rev limiter first. Read at call time, so dev-panel edits
 * apply from the next run.
 */
export function playerCapabilities(): CarCapabilities {
  return {
    topSpeed: Math.min(PLAYER.nitroSpeed, gearedTopSpeed(GEARBOX, ENGINE)),
    lateralSpeedLow: PLAYER.lateralSpeedLow,
    lateralSpeedHigh: PLAYER.lateralSpeedHigh,
    minSpeedOverFlow: PLAYER.brakeSpeedOverFlow,
  };
}

/** Max sideways speed at a forward speed: rises linearly up to `topSpeed`. */
export function lateralSpeedAt(caps: CarCapabilities, speed: number): number {
  return lerp(caps.lateralSpeedLow, caps.lateralSpeedHigh, clamp(speed / caps.topSpeed, 0, 1));
}

/**
 * Forward distance the car covers while moving `lanes` lanes sideways at top
 * speed (the worst case, since speed grows faster than lateral speed).
 * Rows that move the free lane need at least this much room between them.
 */
export function laneShiftDistance(caps: CarCapabilities, lanes: number, laneWidth: number): number {
  return (lanes * laneWidth * caps.topSpeed) / lateralSpeedAt(caps, caps.topSpeed);
}
