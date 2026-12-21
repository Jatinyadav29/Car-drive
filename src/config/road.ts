/** Road layout: lanes, widths and the derived lane centres. */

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
