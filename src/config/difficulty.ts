/** Difficulty ramp tunables. The logic that reads them is `engine/difficulty.ts`. */
import { kmh } from './units';

export const DIFFICULTY = {
  /** Distance over which difficulty ramps from 0 to 1. */
  rampDistance: 7000,
  /** Gap between obstacle rows (m). */
  rowGapStart: 72,
  rowGapEnd: 30,
  rowGapJitter: 0.25,
  /** Chance a row blocks two lanes instead of one. */
  doubleBlockStart: 0.12,
  doubleBlockEnd: 0.6,
  /** Moving traffic speed. */
  flowSpeedStart: kmh(60),
  flowSpeedEnd: kmh(95),
  /** Chance a moving car will change lanes in front of the player. */
  laneChangeStart: 0,
  laneChangeEnd: 0.4,
  /** Difficulty at which each feature unlocks. */
  trucksAt: 0.12,
  workZonesAt: 0.2,
  laneChangersAt: 0.3,
  /** Rows per section before switching between traffic and work zones. */
  sectionRowsMin: 6,
  sectionRowsMax: 11,
  /** Empty road before the first obstacle. */
  graceDistance: 140,
} as const;
