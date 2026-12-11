/** Chase, hood and menu-orbit cameras. */

export const CAMERA = {
  fovBase: 58,
  /** Extra FOV at top speed and on nitro: the main sense-of-speed cue. */
  fovSpeedBonus: 12,
  fovNitroBonus: 8,
  fovResponse: 4,
  /** Portrait screens keep at least this horizontal FOV. */
  minHorizontalFov: 62,
  maxFov: 100,
  chase: { height: 2.7, distance: 7.2, lookAhead: 10, lookHeight: 0.8, follow: 4.5, xFollow: 0.75 },
  hood: { height: 1.2, distance: -0.9, lookAhead: 18, lookHeight: 0.95, follow: 12, xFollow: 1 },
  /** Push the camera back/up on narrow screens. */
  portraitDistanceBonus: 3.2,
  portraitHeightBonus: 1.1,
  steerRoll: 0.035,
  shakeAmount: 0.2,
  shakeDecay: 1.4,
  /** Subtle high-speed road vibration. */
  speedJitter: 0.012,
} as const;

export const MENU_CAMERA = {
  orbitRadius: 7.5,
  portraitRadiusBonus: 3,
  height: 1.7,
  orbitSpeed: 0.12,
  lookHeight: 0.7,
  follow: 2.2,
} as const;
