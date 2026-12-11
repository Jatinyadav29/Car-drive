import { ROAD } from '../config';

/** Length of world kept around the car. */
export const WORLD_SPAN = ROAD.viewAhead + ROAD.viewBehind;
/** Centre z of the world strip (negative = ahead). */
export const WORLD_CENTER_Z = (ROAD.viewBehind - ROAD.viewAhead) / 2;

/**
 * Position of a repeating scenery item: items slide towards the camera
 * (+z) as the car travels and wrap back to the far end.
 */
export function scrollZ(base: number, scroll: number, span: number) {
  const m = (((base + scroll) % span) + span) % span;
  return m - span + ROAD.viewBehind;
}
