/** Obstacle kinds, sizes and spawn weights, and the traffic / lane-change tunables. */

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
  /** Margin on the room a row needs when the free lane moves (laneShiftDistance × this). */
  laneShiftSafety: 1.15,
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
