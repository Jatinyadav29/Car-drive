/** The player car's handling (arcade target-speed model, ADR-002, driven by the engine and gearbox since 2.2, with road load since 2.4) and nitro. */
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
  /**
   * Below its target speed the car accelerates with engine torque through the
   * gearbox (task 2.2). Throttle demand is the speed gap over `throttleBand`
   * (so small cruise-speed ramps don't kick the box down), never less than
   * `minThrottle` while below target, so the car always reaches it.
   */
  throttleBand: 3,
  minThrottle: 0.2,
  /** Brake deceleration above the target, on top of drag and rolling resistance (task 2.4). */
  brakeDecel: 32,
  /**
   * Arcade lift-off deceleration above the target without braking, on top of
   * drag, rolling resistance and engine braking (task 2.4), which alone are
   * only 1–2 m/s². Nitro's push is `ENGINE.nitroTorque`.
   */
  liftOffDecel: 7,
  /** Max sideways speed at low / high forward speed. How quickly the car gets there is `HANDLING` (2.5). */
  lateralSpeedLow: 11,
  lateralSpeedHigh: 15,
  /** Proportional gain when auto-steering towards a swiped lane. */
  laneSeekGain: 2.2,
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
