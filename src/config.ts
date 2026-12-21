/**
 * Every gameplay, rendering and audio tunable lives here.
 * Units: metres, seconds, metres/second (multiply by 3.6 for km/h).
 */

const kmh = (v: number) => v / 3.6;

export const ROAD = {
  laneCount: 3,
  laneWidth: 4,
  /** Extra tarmac outside the outer lane lines. */
  shoulder: 1.4,
  /** Length of road kept in front of the car. */
  viewAhead: 230,
  /** Length of road kept behind the car (for the camera). */
  viewBehind: 30,
} as const;

export const ROAD_HALF_WIDTH = (ROAD.laneCount * ROAD.laneWidth) / 2 + ROAD.shoulder;
export const LANE_CENTERS: readonly number[] = Array.from(
  { length: ROAD.laneCount },
  (_, i) => (i - (ROAD.laneCount - 1) / 2) * ROAD.laneWidth,
);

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

export const DAMAGE = {
  max: 100,
  /** Every impact has a base cost plus a fraction of relative closing speed. */
  base: 8,
  perMeterPerSecond: 0.38,
  maxPerImpact: 42,
  wreckAt: 100,
};

export const MODES = {
  timeAttackSeconds: 120,
} as const;

export const WEATHER = {
  wetGrip: 0.76,
  wetLateralSpeed: 0.88,
  rainCount: 180,
  rainFallSpeed: 13,
  rainFollowSpeed: 0.72,
} as const;

export const COINS = {
  spawnChancePerRow: 0.45,
  value: 1,
  maxUpgradeLevel: 5,
} as const;

export const COLLISION = {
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

export const DIFFICULTY = {
  /** Distance over which difficulty ramps from 0 to 1. */
  rampDistance: 7000,
  /** Gap between obstacle rows (m). */
  rowGapStart: 72,
  rowGapEnd: 30,
  rowGapJitter: 0.25,
  /** Chance a row blocks two lanes instead of one. */
  doubleBlockStart: 0.12,
  doubleBlockEnd: 0.6,
  /** Moving traffic speed. */
  flowSpeedStart: kmh(60),
  flowSpeedEnd: kmh(95),
  /** Chance a moving car will change lanes in front of the player. */
  laneChangeStart: 0,
  laneChangeEnd: 0.4,
  /** Difficulty at which each feature unlocks. */
  trucksAt: 0.12,
  workZonesAt: 0.2,
  laneChangersAt: 0.3,
  /** Rows per section before switching between traffic and work zones. */
  sectionRowsMin: 6,
  sectionRowsMax: 11,
  /** Empty road before the first obstacle. */
  graceDistance: 140,
} as const;

export type ObstacleKind = 'sedan' | 'coupe' | 'truck' | 'cone' | 'barrier' | 'coin';

export interface ObstacleSpec {
  halfWidth: number;
  halfLength: number;
  moving: boolean;
  /** Relative spawn weight inside its section type. */
  weight: number;
}

export const OBSTACLES: Record<ObstacleKind, ObstacleSpec> = {
  sedan: { halfWidth: 0.92, halfLength: 2.15, moving: true, weight: 5 },
  coupe: { halfWidth: 0.88, halfLength: 1.95, moving: true, weight: 3 },
  truck: { halfWidth: 1.2, halfLength: 4.6, moving: true, weight: 2 },
  cone: { halfWidth: 0.32, halfLength: 0.32, moving: false, weight: 4 },
  barrier: { halfWidth: 1.05, halfLength: 0.3, moving: false, weight: 3 },
  coin: { halfWidth: 0.42, halfLength: 0.12, moving: false, weight: 0 },
};

export const TRAFFIC = {
  maxObstacles: 48,
  /** Obstacles are recycled once this far behind the car. */
  despawnBehind: 14,
  /** Lane changers signal for this long before moving. */
  blinkSeconds: 0.9,
  laneChangeSeconds: 1.3,
  /** Lane changes trigger when the car is between these distances ahead. */
  laneChangeTriggerFar: -75,
  laneChangeTriggerNear: -38,
  /** Clear distance needed in the target lane. */
  laneChangeClearance: 14,
  /** Cluster window used to guarantee a free lane. */
  wallWindow: 9,
  /** Cones in a work-zone row are spread along this length. */
  coneSpacing: 3.2,
  conesPerRow: 3,
  /** Visual signal rates and body yaw while changing lanes. */
  blinkHz: 2.2,
  barrierFlashHz: 1.4,
  laneChangeYaw: 0.09,
  paintColors: ['#b8322a', '#d8d2c4', '#24508f', '#d9a23a', '#4d5560', '#6e2b47', '#2d6b58', '#121418'],
} as const;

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

export const EFFECTS = {
  bloomIntensity: 1.05,
  bloomThreshold: 0.62,
  bloomSmoothing: 0.25,
  /** Speed (fraction of nitro speed) at which radial blur starts. */
  blurStart: 0.55,
  blurMax: 0.55,
  streakCount: 70,
  streakStart: 0.45,
  /** Streaks travel faster than the road to exaggerate speed. */
  streakSpeedFactor: 1.8,
  streakLengthPerSpeed: 0.12,
  streakNearZ: 12,
  streakFarZ: -140,
  /** Speed blur strength multiplier while boosting. */
  blurNitroBoost: 1.6,
  vignetteDarkness: 0.62,
} as const;

export const WORLD = {
  fogColor: '#05070d',
  fogNear: 40,
  fogFar: 210,
  background: '#04060b',
  lampSpacing: 34,
  lampHeight: 6.2,
  lampColor: '#ffb867',
  treeCount: 70,
  treeBand: [ROAD_HALF_WIDTH + 4, ROAD_HALF_WIDTH + 32] as const,
  postSpacing: 4,
  /** Real headlight spot lights. */
  headlightIntensity: 60,
  headlightRange: 55,
  moonColor: '#dfe6ff',
} as const;

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityProfile {
  dpr: [number, number];
  bloom: boolean;
  motionBlur: boolean;
  streaks: boolean;
  treeFraction: number;
}

export const QUALITY: Record<QualityTier, QualityProfile> = {
  low: { dpr: [0.75, 1], bloom: false, motionBlur: false, streaks: true, treeFraction: 0.4 },
  medium: { dpr: [1, 1.5], bloom: true, motionBlur: false, streaks: true, treeFraction: 0.7 },
  high: { dpr: [1, 2], bloom: true, motionBlur: true, streaks: true, treeFraction: 1 },
};

export const PERFORMANCE = {
  /** Average frame time (ms) above which quality steps down. */
  downgradeFrameMs: 21,
  sampleSeconds: 2.5,
  /** Ignore the first seconds after (re)start while shaders warm up. */
  warmupSeconds: 2,
  /** Fixed simulation tick (60 Hz) and maximum elapsed time accepted per frame. */
  simulationStep: 1 / 60,
  maxFrameDelta: 0.1,
} as const;

export const AUDIO = {
  masterVolume: 0.5,
  engineBaseHz: 38,
  engineHzPerKmh: 0.55,
  engineNitroHz: 38,
  windGainMax: 0.22,
  ambientGain: 0.07,
  fadeSeconds: 0.06,
  /** Engine loudness by state. */
  engineMenu: 0.08,
  engineDriving: 0.16,
  engineNitroExtra: 0.06,
  engineWrecked: 0.05,
  engineFilterBaseHz: 300,
  engineFilterHzPerKmh: 6,
  engineFilterNitroHz: 900,
  uiClickGain: 0.06,
} as const;

export const STORAGE_KEYS = {
  best: 'bnr.best.v3',
  legacyBest: 'bnr.best.v2',
  ghosts: 'bnr.ghosts.v1',
  wallet: 'bnr.wallet.v1',
  upgrades: 'bnr.upgrades.v1',
  settings: 'bnr.settings.v2',
} as const;

export const ASSETS = {
  carModel: '/models/blue-train-v2.glb',
  carModelBytes: 2_015_948,
} as const;

export const CONTROLS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttle: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  nitro: ['Space', 'ShiftLeft', 'ShiftRight'],
  /** Discrete lane hops (handy on keyboards too). */
  laneLeft: ['KeyQ'],
  laneRight: ['KeyE'],
  pause: ['Escape', 'KeyP'],
  mute: ['KeyM'],
  camera: ['KeyC'],
  confirm: ['Enter'],
  restart: ['KeyR'],
  /** Minimum swipe distance as a fraction of the screen width (px floor). */
  swipeFraction: 0.07,
  swipeMinPx: 28,
  /** Max movement / duration for a touch to count as a tap. */
  tapMaxPx: 14,
  tapMaxMs: 260,
} as const;

/** Procedural texture layout (road markings are painted into one scrolling texture). */
export const ROAD_TEXTURE = {
  /** Metres of road covered by one texture tile. */
  tileLength: 24,
  dashLength: 6,
  pixelsPerMeter: 24,
  lineWidth: 0.16,
  edgeLineInset: 0.5,
  asphalt: '#15171c',
  asphaltSpeckle: 2600,
  lineColor: '#e9e4d6',
  edgeColor: '#e8b64a',
} as const;

export const SCENERY = {
  railHeight: 0.62,
  railOffset: 0.55,
  postHeight: 0.7,
  /** Width of the light pool decal under each street lamp. */
  lampPoolSize: 13,
  lampGlowSize: 3.2,
  /** Distance of the lamp poles outside the road edge. */
  lampPoleOffset: 1.4,
  /** The single real point light that follows the nearest lamp. */
  lampLightIntensity: 140,
  lampLightDistance: 22,
  moonSize: 14,
  lampPoolOpacity: 0.55,
  lampArm: 2.2,
  skylineRadius: 300,
  skylineHeight: 42,
  starCount: 900,
  /** Hills silhouette ring. */
  hillRadius: 240,
} as const;

export const CAR_VISUAL = {
  /** The model is normalised to this width (m). */
  width: 2.1,
  wheelNames: [
    { names: ['Wheel_FL_01', 'Wheel_FL.001'], spin: 1, front: true },
    { names: ['Wheel_FR_02', 'Wheel_FR.001'], spin: -1, front: true },
    { names: ['Wheel_BL_03', 'Wheel_BL.001'], spin: 1, front: false },
    { names: ['Wheel_BR_04', 'Wheel_BR.001'], spin: -1, front: false },
  ],
  maxWheelSteer: 0.42,
  pitchPerAccel: 0.006,
  maxPitch: 0.05,
  rollPerLateral: 0.012,
  maxRoll: 0.08,
  yawPerLateral: 0.018,
  hitWobble: 0.12,
  headlightX: 0.56,
  headlightHeight: 0.42,
  headlightAngle: 0.5,
  headlightPenumbra: 0.6,
  brakeLightIdle: 0.55,
  brakeLightBraking: 2.2,
  brakeLampX: 0.62,
  brakeLampHeight: 0.3,
  brakeLampSize: 0.32,
  /** Soft moon-coloured fill so the black car reads at night. */
  fillHeight: 3.2,
  fillDistance: 1.5,
  fillIntensity: 7,
  nitroFlameLength: 1.1,
  blobShadowScale: 1.5,
} as const;

export const MENU_CAMERA = {
  orbitRadius: 7.5,
  portraitRadiusBonus: 3,
  height: 1.7,
  orbitSpeed: 0.12,
  lookHeight: 0.7,
  follow: 2.2,
} as const;
