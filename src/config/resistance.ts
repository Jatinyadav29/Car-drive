/**
 * Forces that slow the player car (task 2.4, `engine/resistance.ts`): air
 * drag, which grows with the square of speed, and tyre rolling resistance,
 * which is constant while moving. Per-car values arrive with 3.1.
 * Units: kg/m³, m², unitless and m/s². The mass is `GEARBOX.mass`.
 */
export const RESISTANCE = {
  /** Air density at sea level. */
  airDensity: 1.2,
  /** Drag coefficient times frontal area (Cd·A), typical of a big GT. */
  dragArea: 0.7,
  /** Rolling-resistance coefficient of road tyres on asphalt. */
  rollingCoeff: 0.013,
  gravity: 9.81,
} as const;
