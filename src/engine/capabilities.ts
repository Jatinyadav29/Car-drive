import { PROFILES, STARTER, type DrivingProfile } from '../config';
import { lateralLag } from './handling';
import { clamp, lerp } from './math';
import { terminalSpeed } from './resistance';

export type UpgradeType = 'engine' | 'nitro' | 'handling';
export interface UpgradeLevels { engine: number; nitro: number; handling: number }
export const DEFAULT_UPGRADES: UpgradeLevels = { engine: 0, nitro: 0, handling: 0 };
export const MAX_UPGRADE_LEVEL = 5;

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
  /** How quickly sideways speed follows the steering at `topSpeed` (1/s, task 2.5). */
  lateralResponseHigh: number;
  /** Most sideways acceleration the tyres give (m/s², task 2.5). */
  lateralGrip: number;
  /** Lowest speed the brake holds, as a multiple of traffic flow speed. Must be > 1. */
  minSpeedOverFlow: number;
  acceleration: number;
  nitroSpeed: number;
  nitroDrainPerSec: number;
  lateralResponse: number;
}

/**
 * The capabilities of the selected car, read from `PLAYER`,
 * `ENGINE`, `GEARBOX`, `RESISTANCE` and `HANDLING`. Top speed is the nitro target, or
 * lower if the car runs out of pull first: top gear at the rev limiter, or
 * where drive force with nitro falls to drag (2.4). Read at call time, so
 * dev-panel edits apply from the next run.
 */
export function playerCapabilities(profile: DrivingProfile = PROFILES[STARTER.id]): CarCapabilities {
  const { player: PLAYER, engine: ENGINE, gearbox: GEARBOX, resistance: RESISTANCE, handling: HANDLING } = profile;
  return {
    topSpeed: Math.min(PLAYER.nitroSpeed, terminalSpeed(GEARBOX, ENGINE, RESISTANCE, ENGINE.nitroTorque)),
    lateralSpeedLow: PLAYER.lateralSpeedLow,
    lateralSpeedHigh: PLAYER.lateralSpeedHigh,
    lateralResponseHigh: HANDLING.steerResponseHigh,
    lateralGrip: HANDLING.lateralGrip,
    minSpeedOverFlow: PLAYER.brakeSpeedOverFlow,
    acceleration: ENGINE.nitroTorque / GEARBOX.mass,
    nitroSpeed: Math.min(PLAYER.nitroSpeed, terminalSpeed(GEARBOX, ENGINE, RESISTANCE, ENGINE.nitroTorque)),
    nitroDrainPerSec: 0.28,
    lateralResponse: HANDLING.steerResponseHigh,
  };
}

export function capabilitiesFor(levels: Partial<UpgradeLevels> = {}, profile: DrivingProfile = PROFILES[STARTER.id]): CarCapabilities {
  const base = playerCapabilities(profile);
  const engine = clamp(levels.engine ?? 0, 0, MAX_UPGRADE_LEVEL);
  const nitro = clamp(levels.nitro ?? 0, 0, MAX_UPGRADE_LEVEL);
  const handling = clamp(levels.handling ?? 0, 0, MAX_UPGRADE_LEVEL);
  return {
    ...base,
    topSpeed: base.topSpeed * (1 + engine * 0.022) * (1 + nitro * 0.012),
    lateralSpeedLow: base.lateralSpeedLow * (1 + handling * 0.045),
    lateralSpeedHigh: base.lateralSpeedHigh * (1 + handling * 0.045),
    lateralResponseHigh: base.lateralResponseHigh * (1 + handling * 0.08),
    acceleration: base.acceleration * (1 + engine * 0.075),
    nitroSpeed: base.nitroSpeed * (1 + engine * 0.022) * (1 + nitro * 0.012),
    nitroDrainPerSec: base.nitroDrainPerSec * (1 - nitro * 0.055),
    lateralResponse: base.lateralResponse * (1 + handling * 0.08),
  };
}

export function upgradeCost(level: number): number { return 18 + Math.max(0, level) * 14; }

/** Max sideways speed at a forward speed: rises linearly up to `topSpeed`. */
export function lateralSpeedAt(caps: CarCapabilities, speed: number): number {
  return lerp(caps.lateralSpeedLow, caps.lateralSpeedHigh, clamp(speed / caps.topSpeed, 0, 1));
}

/**
 * Forward distance the car covers while moving `lanes` lanes sideways at top
 * speed (the worst case, since speed grows faster than lateral speed),
 * starting from straight: each lane crossing pays steering lag/grip (2.5)
 * before reaching full sideways speed. Rows that move the free lane need at
 * least this much room between them.
 */
export function laneShiftDistance(caps: CarCapabilities, lanes: number, laneWidth: number): number {
  if (lanes <= 0) return 0;
  const vMax = lateralSpeedAt(caps, caps.topSpeed);
  const lag = lateralLag(vMax, caps.lateralResponseHigh, caps.lateralGrip);
  return lanes * (laneWidth / vMax + lag) * caps.topSpeed;
}
