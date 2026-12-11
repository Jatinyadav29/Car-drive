import { DIFFICULTY, PLAYER } from '../config';
import { lerp, smoothstep } from './math';

/** 0 → 1 over the ramp distance, eased so the early game ramps gently. */
export function difficultyAt(distance: number): number {
  return smoothstep(distance / DIFFICULTY.rampDistance);
}

export interface DifficultyParams {
  level: number;
  rowGap: number;
  doubleBlockChance: number;
  flowSpeed: number;
  laneChangeChance: number;
  cruiseSpeed: number;
  trucks: boolean;
  workZones: boolean;
  laneChangers: boolean;
}

export function difficultyParams(level: number): DifficultyParams {
  return {
    level,
    rowGap: lerp(DIFFICULTY.rowGapStart, DIFFICULTY.rowGapEnd, level),
    doubleBlockChance: lerp(DIFFICULTY.doubleBlockStart, DIFFICULTY.doubleBlockEnd, level),
    flowSpeed: lerp(DIFFICULTY.flowSpeedStart, DIFFICULTY.flowSpeedEnd, level),
    laneChangeChance: level >= DIFFICULTY.laneChangersAt
      ? lerp(DIFFICULTY.laneChangeStart, DIFFICULTY.laneChangeEnd, level)
      : 0,
    cruiseSpeed: lerp(PLAYER.cruiseSpeedStart, PLAYER.cruiseSpeedEnd, level),
    trucks: level >= DIFFICULTY.trucksAt,
    workZones: level >= DIFFICULTY.workZonesAt,
    laneChangers: level >= DIFFICULTY.laneChangersAt,
  };
}
