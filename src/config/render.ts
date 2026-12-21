/** Rendering: post effects, world and scenery look, quality tiers, frame budget, the current car model. */
import { ROAD_HALF_WIDTH } from './road';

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
  antialias: boolean;
}

export const QUALITY: Record<QualityTier, QualityProfile> = {
  low: { dpr: [0.75, 1], bloom: false, motionBlur: false, streaks: true, treeFraction: 0.4, antialias: false },
  medium: { dpr: [1, 1.5], bloom: true, motionBlur: false, streaks: true, treeFraction: 0.7, antialias: false },
  high: { dpr: [1, 2], bloom: true, motionBlur: true, streaks: true, treeFraction: 1, antialias: true },
};

export const PERFORMANCE = {
  /** Average frame time (ms) above which quality steps down. */
  downgradeFrameMs: 21,
  sampleSeconds: 2.5,
  /** Ignore the first seconds after (re)start while shaders warm up. */
  warmupSeconds: 2,
  maxFrameDelta: 1 / 20,
} as const;

export const ASSETS = {
  carModel: '/models/blue-train-v2.glb',
  carModelBytes: 2_015_948,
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
  /** Front-wheel angle at top speed, as a fraction of `maxWheelSteer` (speed-sensitive steering, 2.5). */
  wheelSteerAtTop: 0.4,
  yawPerLateral: 0.018,
  /** Extra body yaw at full slip: the tail steps out (2.5). Pitch and roll come from `game.player.body`. */
  slipYaw: 0.14,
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
