/** Run rules: lives and damage, points, near misses and combos. */

export const LIVES = {
  max: 3,
  invulnSeconds: 1.6,
  hitSpeedFactor: 0.55,
  /** Sideways speed (m/s) the car is pushed away from an obstacle. */
  knockbackSpeed: 7,
} as const;

export const SCORING = {
  pointsPerMeter: 1,
  nearMissPoints: 150,
  /** Lateral gap (m) between bodies that still counts as a near miss. */
  nearMissGap: 0.95,
  /**
   * A wider "close pass" (e.g. overtaking in the next lane) also feeds the
   * combo, but only at speed and for fewer points.
   */
  closePassGap: 2.4,
  closePassMinSpeed: 150 / 3.6,
  closePassPointsFactor: 0.4,
  /** Multiplier gained per near miss in a combo. */
  comboStep: 0.25,
  maxMultiplier: 5,
  /** Seconds a combo survives without a new near miss. */
  comboWindow: 4,
} as const;
