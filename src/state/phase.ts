import type { SimPhase } from '../engine/types';

/**
 * App phase: what the player is looking at (ADR-011). The engine has its own `SimPhase`;
 * `garage` is app-only and the engine stays in its `menu` attract mode behind it.
 */
export type Phase = SimPhase | 'garage';

/**
 * Every allowed phase change. `startRun` from `paused` or `over` is a restart
 * (`paused → playing` also covers resume; the store's `runId` tells them apart).
 */
export const TRANSITIONS: Readonly<Record<Phase, readonly Phase[]>> = {
  menu: ['garage', 'playing'],
  garage: ['menu', 'playing'],
  playing: ['paused', 'over'],
  paused: ['playing', 'menu'],
  over: ['playing', 'menu'],
};

export const canTransition = (from: Phase, to: Phase): boolean => TRANSITIONS[from].includes(to);

/** The phase after asking to go from `from` to `to`: `to` if allowed, otherwise `from` (no change). */
export const transition = (from: Phase, to: Phase): Phase => (canTransition(from, to) ? to : from);
