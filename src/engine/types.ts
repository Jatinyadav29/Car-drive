import type { ObstacleKind } from '../config';

/** The simulation's phase. The app adds `garage` on top (state/phase.ts). */
export type SimPhase = 'menu' | 'playing' | 'paused' | 'over';

/** Continuous input sampled once per frame. */
export interface InputState {
  /** -1 (left) … 1 (right). */
  steer: number;
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
}

export type LaneChangeState = 'none' | 'armed' | 'blinking' | 'moving';

export interface Obstacle {
  id: number;
  active: boolean;
  kind: ObstacleKind;
  moving: boolean;
  lane: number;
  x: number;
  /** Relative to the player: negative is ahead, positive is behind. */
  z: number;
  speed: number;
  halfWidth: number;
  halfLength: number;
  colorIndex: number;
  /** Small per-instance variation used by the renderer (0..1). */
  variant: number;
  passed: boolean;
  hit: boolean;
  laneChange: LaneChangeState;
  laneChangeT: number;
  fromX: number;
  toLane: number;
}

export interface PlayerState {
  x: number;
  vx: number;
  speed: number;
  /** Smoothed steering -1..1, used for visuals. */
  steer: number;
  nitro: number;
  boosting: boolean;
  braking: boolean;
  lives: number;
  invuln: number;
  shake: number;
  flash: number;
  halfWidth: number;
  halfLength: number;
}

export interface RunStats {
  score: number;
  distance: number;
  topSpeed: number;
  nearMisses: number;
  bestCombo: number;
  duration: number;
}

export type GameEvent =
  | { type: 'nearMiss'; close: boolean; points: number; combo: number; multiplier: number; side: -1 | 1 }
  | { type: 'hit'; livesLeft: number }
  | { type: 'comboEnd'; combo: number }
  | { type: 'gameOver' };
