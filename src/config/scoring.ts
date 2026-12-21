/** Run rules: lives and damage, points, near misses and combos. */

export const LIVES = {
  max: 3,
  invulnSeconds: 1.6,
  hitSpeedFactor: 0.55,
  /** Sideways speed (m/s) the car is pushed away from an obstacle. */
  knockbackSpeed: 7,
} as const;

export const DAMAGE = { max: 100, base: 8, perMeterPerSecond: 0.38, maxPerImpact: 42, wreckAt: 100 } as const;
export const MODES = { timeAttackSeconds: 120 } as const;
export const WEATHER = { wetGrip: 0.76, wetLateralSpeed: 0.88, rainCount: 180, rainFallSpeed: 13, rainFollowSpeed: 0.72 } as const;
export const COINS = { spawnChancePerRow: 0.45, value: 1, maxUpgradeLevel: 5 } as const;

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
