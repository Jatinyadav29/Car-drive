/**
 * How the player car turns, grips, slides and leans (task 2.5,
 * `engine/handling.ts`). Per-car values arrive with 3.1. The car's top
 * sideways speeds stay in `PLAYER` (they feed `CarCapabilities`).
 * Units: 1/s, m/s², radians, Hz.
 */
export const HANDLING = {
  /**
   * Speed-sensitive steering: how quickly sideways speed follows the steering
   * input (1/s), at a standstill and at top speed. Calmer at speed.
   */
  steerResponseLow: 14,
  steerResponseHigh: 10,
  /**
   * Tyre grip: the most sideways acceleration the tyres give (m/s²). Arcade
   * scale: a normal lane change from straight never reaches it; a sharp
   * reversal at speed, or a knock from a hit, does, and the car slides.
   */
  lateralGrip: 160,
  /** Demand this fraction above the grip makes a full slide (slip 1). */
  slideRange: 0.6,
  /** Grip lost while fully sliding (0..1): a slide carries on a little once started. */
  slideGripLoss: 0.3,
  /** How fast slip builds (1/s) and how fast the tyres recover from it (1/s). */
  slipRise: 12,
  slipRecovery: 2.5,
  /** Slip a hit starts (the knockback slides the car). */
  hitSlip: 0.8,
  /** Body pitch per m/s² of forward acceleration (nose up when accelerating, down under braking). */
  pitchPerAccel: 0.0018,
  maxPitch: 0.06,
  /** Body roll per m/s² of sideways acceleration (leans away from the turn). */
  rollPerAccel: 0.00055,
  maxRoll: 0.08,
  /** Suspension: natural frequency (Hz) and damping ratio (below 1 overshoots a little). */
  bodyFrequency: 1.6,
  bodyDamping: 0.55,
  /** Body angular kicks (rad/s) from a hit: a nose dive and a roll away from the obstacle. */
  hitPitchKick: -0.6,
  hitRollKick: 0.9,
} as const;
