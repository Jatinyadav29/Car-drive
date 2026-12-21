/**
 * The player car's engine (task 2.1, `engine/motor.ts`): a big turbocharged
 * GT engine with a broad, flat torque plateau. Per-car engines arrive with 3.1.
 * Units: rpm, N·m and kg·m².
 */
export const ENGINE = {
  /** Speed the idle controller holds with no throttle. */
  idleRpm: 850,
  /** Where the tachometer turns red, and where auto mode upshifts (2.2). */
  redlineRpm: 6500,
  /** The rev limiter cuts fuel at or above this. Must be above `redlineRpm`. */
  limiterRpm: 6800,
  /** Fuel comes back once revs fall this far below `limiterRpm`. */
  limiterHysteresis: 300,
  /**
   * Full-throttle torque at the crank, as [rpm, N·m] points in rising rpm order.
   * Linear between points, and flat beyond the first and last.
   */
  torqueCurve: [
    [1000, 430],
    [1500, 620],
    [2000, 720],
    [3000, 760],
    [4500, 760],
    [5500, 720],
    [6300, 640],
    [6800, 560],
  ],
  /** Engine-braking torque with the throttle closed, at idle and at the limiter (rises linearly). */
  frictionIdle: 25,
  frictionMax: 110,
  /** Rotating inertia of the engine alone, which sets how fast it revs out of gear. */
  inertia: 0.6,
  /** The idle controller opens the throttle up to `idleThrottle`, reached `idleBand` rpm below idle. */
  idleThrottle: 0.5,
  idleBand: 150,
  /**
   * Extra crank torque while boosting (task 2.4), scaled by the throttle like
   * the engine's own. It goes through the gear, so nitro pulls hardest in low
   * gears, and the rev limiter cuts it with the fuel.
   */
  nitroTorque: 800,
} as const;
