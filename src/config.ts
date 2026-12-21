// Backward-compatible barrel for the domain modules in config/.
export * from './config/index';

export const DAMAGE = { max: 100, base: 8, perMeterPerSecond: 0.65, maxPerImpact: 42, wreckAt: 100 } as const;
export const MODES = { timeAttackSeconds: 120 } as const;
export const WEATHER = { wetGrip: 0.76, wetLateralSpeed: 0.88, rainCount: 180, rainFallSpeed: 13, rainFollowSpeed: 0.72 } as const;
export const COINS = { spawnChancePerRow: 0.45, value: 1, maxUpgradeLevel: 5 } as const;
