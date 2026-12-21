import type { DifficultyPreset } from './difficulty';
import type { GameMode, Weather } from './types';
import type { UpgradeLevels } from './capabilities';
import type { CarId } from '../config';

export interface GhostRecord {
  car?: CarId;
  seed: number;
  preset: DifficultyPreset;
  mode: GameMode;
  weather: Weather;
  upgrades: UpgradeLevels;
  halfWidth: number;
  halfLength: number;
  score: number;
  inputs: string;
}

export function encodeInputBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeInputBytes(encoded: string): Uint8Array | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
