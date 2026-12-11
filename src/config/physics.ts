/** The player car's handling (arcade target-speed model, ADR-002) and nitro. */
import { kmh } from './units';

export const PLAYER = {
  /** Footprint used before the GLB is measured. */
  halfWidth: 1.05,
  halfLength: 2.7,
  /** Speed the car cruises at with no input, ramps with difficulty. */
  cruiseSpeedStart: kmh(95),
  cruiseSpeedEnd: kmh(165),
  /** Holding throttle. */
  throttleSpeed: kmh(205),
  /** Holding nitro. */
  nitroSpeed: kmh(265),
  /** Holding brake, as a fraction of traffic flow speed (always faster than traffic). */
  brakeSpeedOverFlow: 1.25,
  accel: 11,
  nitroAccel: 24,
  brakeDecel: 32,
  /** Natural deceleration when above target speed without braking. */
  coastDecel: 9,
  /** Max sideways speed at low / high forward speed. */
  lateralSpeedLow: 11,
  lateralSpeedHigh: 15,
  lateralResponse: 12,
  /** Proportional gain when auto-steering towards a swiped lane. */
  laneSeekGain: 1.6,
  laneSnapEpsilon: 0.08,
  /** Gap from the road edge the car may not cross. */
  edgeMargin: 0.25,
  /** Attract-mode speed shown behind the start screen. */
  attractSpeed: kmh(70),
  /** Deceleration after the run ends. */
  wreckDecel: 14,
  /** Hitbox width as a fraction of the visual width (a little forgiving). */
  hitboxScale: 0.86,
  /** Attract-mode weave amplitude (m) and frequency. */
  attractWeave: 1.4,
  attractWeaveHz: 0.05,
} as const;

export const NITRO = {
  drainPerSec: 0.32,
  regenPerSec: 0.045,
  nearMissRefill: 0.1,
  closePassRefill: 0.05,
  /** Minimum charge to start boosting (avoids flicker at empty). */
  minToStart: 0.08,
} as const;
