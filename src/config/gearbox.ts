/**
 * The player car's gearbox and driven wheels (task 2.2, `engine/gearbox.ts`).
 * A six-speed dual-clutch box with short, arcade-friendly gearing: 6th gear
 * hits the rev limiter just above `PLAYER.nitroSpeed`. Per-car gearing arrives with 3.1.
 * Units: ratios are unitless, metres, kg and seconds.
 */
export const GEARBOX = {
  /** Gear ratios, 1st to top. Each must be shorter (smaller) than the one before. */
  ratios: [3.3, 2.3, 1.75, 1.4, 1.16, 1.0],
  /** Differential ratio, multiplied into every gear. */
  finalDrive: 3.42,
  /** Fraction of crank torque that reaches the wheels. */
  efficiency: 0.9,
  /** Driven wheel radius. */
  wheelRadius: 0.36,
  /**
   * Mass the drive force pushes. Lighter than a real GT (about 2.2 t) on
   * purpose: it keeps the arcade punch that the old constant `accel` had.
   */
  mass: 1150,
  /** Clutch-open time per shift. No drive force reaches the wheels meanwhile. */
  shiftTime: 0.18,
  /**
   * Auto-mode shift points. At full throttle demand the box upshifts at
   * `upshiftRpm` and kicks down below `downshiftRpm`; with no demand
   * (cruising) it uses the `cruise*` pair. Demand in between interpolates.
   */
  upshiftRpm: 6300,
  downshiftRpm: 4000,
  cruiseUpshiftRpm: 3000,
  cruiseDownshiftRpm: 1500,
} as const;
