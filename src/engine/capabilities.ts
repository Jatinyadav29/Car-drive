import { COINS, NITRO, PLAYER } from '../config';

export type UpgradeType = 'engine' | 'nitro' | 'handling';

export interface UpgradeLevels {
  engine: number;
  nitro: number;
  handling: number;
}

export interface CarCapabilities {
  speedMultiplier: number;
  throttleSpeed: number;
  nitroSpeed: number;
  acceleration: number;
  nitroAcceleration: number;
  lateralSpeedLow: number;
  lateralSpeedHigh: number;
  lateralResponse: number;
  nitroDrainPerSec: number;
  nitroRegenPerSec: number;
}

export const DEFAULT_UPGRADES: UpgradeLevels = { engine: 0, nitro: 0, handling: 0 };
export const MAX_UPGRADE_LEVEL = COINS.maxUpgradeLevel;

export function capabilitiesFor(levels: Partial<UpgradeLevels> = {}): CarCapabilities {
  const engine = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, levels.engine ?? 0));
  const nitro = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, levels.nitro ?? 0));
  const handling = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, levels.handling ?? 0));
  const speedScale = 1 + engine * 0.022;
  return {
    speedMultiplier: speedScale,
    throttleSpeed: PLAYER.throttleSpeed * speedScale,
    nitroSpeed: PLAYER.nitroSpeed * speedScale * (1 + nitro * 0.012),
    acceleration: PLAYER.accel * (1 + engine * 0.075),
    nitroAcceleration: PLAYER.nitroAccel * (1 + nitro * 0.1),
    lateralSpeedLow: PLAYER.lateralSpeedLow * (1 + handling * 0.045),
    lateralSpeedHigh: PLAYER.lateralSpeedHigh * (1 + handling * 0.045),
    lateralResponse: PLAYER.lateralResponse * (1 + handling * 0.08),
    nitroDrainPerSec: NITRO.drainPerSec * (1 - nitro * 0.055),
    nitroRegenPerSec: NITRO.regenPerSec * (1 + nitro * 0.11),
  };
}

export function upgradeCost(level: number): number {
  return 18 + Math.max(0, level) * 14;
}
