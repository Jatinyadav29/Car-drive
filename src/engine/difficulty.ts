import { DIFFICULTY, PLAYER } from '../config';
import { lerp, smoothstep } from './math';

/** 0 → 1 over the ramp distance, eased so the early game ramps gently. */
export function difficultyAt(distance: number): number {
  return smoothstep(distance / DIFFICULTY.rampDistance);
}

export type DifficultyPreset = 'easy' | 'normal' | 'hard' | 'insane';

export const DIFFICULTY_PRESETS: readonly { id: DifficultyPreset; label: string; description: string; rowGap: number; flow: number; blocks: number }[] = [
  { id: 'easy', label: 'Easy', description: 'More room to learn', rowGap: 1.3, flow: 0.82, blocks: 0.65 },
  { id: 'normal', label: 'Normal', description: 'The intended challenge', rowGap: 1, flow: 1, blocks: 1 },
  { id: 'hard', label: 'Hard', description: 'Two-way traffic', rowGap: 0.88, flow: 1.08, blocks: 1.12 },
  { id: 'insane', label: 'Insane', description: 'Maximum pressure', rowGap: 0.76, flow: 1.16, blocks: 1.25 },
];

export interface DifficultyParams {
  level: number;
  preset: DifficultyPreset;
  rowGap: number;
  doubleBlockChance: number;
  flowSpeed: number;
  laneChangeChance: number;
  cruiseSpeed: number;
  trucks: boolean;
  workZones: boolean;
  laneChangers: boolean;
  twoWay: boolean;
}

export function difficultyParams(level: number, preset: DifficultyPreset = 'normal', forceTwoWay = false): DifficultyParams {
  const profile = DIFFICULTY_PRESETS.find((p) => p.id === preset) ?? DIFFICULTY_PRESETS[1];
  return {
    level,
    preset,
    rowGap: lerp(DIFFICULTY.rowGapStart, DIFFICULTY.rowGapEnd, level) * profile.rowGap,
    doubleBlockChance: Math.min(0.8, lerp(DIFFICULTY.doubleBlockStart, DIFFICULTY.doubleBlockEnd, level) * profile.blocks),
    flowSpeed: lerp(DIFFICULTY.flowSpeedStart, DIFFICULTY.flowSpeedEnd, level) * profile.flow,
    laneChangeChance: level >= DIFFICULTY.laneChangersAt
      ? lerp(DIFFICULTY.laneChangeStart, DIFFICULTY.laneChangeEnd, level)
      : 0,
    cruiseSpeed: lerp(PLAYER.cruiseSpeedStart, PLAYER.cruiseSpeedEnd, level) * profile.flow,
    trucks: level >= DIFFICULTY.trucksAt,
    workZones: level >= DIFFICULTY.workZonesAt,
    laneChangers: level >= DIFFICULTY.laneChangersAt,
    twoWay: forceTwoWay || preset === 'hard' || preset === 'insane',
  };
}
