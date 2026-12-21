import type { ObstacleKind } from '../config';

export type Phase = 'menu' | 'playing' | 'paused' | 'over';
export type GameMode = 'endless' | 'timeAttack' | 'twoWay';
export type Weather = 'dry' | 'rain';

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
  damage: number;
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
  coins: number;
  duration: number;
}

export type GameEvent =
  | { type: 'nearMiss'; close: boolean; points: number; combo: number; multiplier: number; tier: string; side: -1 | 1 }
  | { type: 'hit'; damage: number; totalDamage: number; impactSpeed: number }
  | { type: 'coin'; amount: number }
  | { type: 'comboEnd'; combo: number }
  | { type: 'gameOver' };
