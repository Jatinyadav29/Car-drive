import type { ObstacleKind } from '../config';

/**
 * Low-poly traffic and hazards, described as parts so each part type renders
 * as one InstancedMesh across every vehicle (about 20 draw calls total).
 * Vehicles face -z (same direction as the player), so +z is the rear.
 */
export type PartMaterial =
  | 'paint'
  | 'dark'
  | 'glass'
  | 'tire'
  | 'tail'
  | 'blinkerL'
  | 'blinkerR'
  | 'reflector'
  | 'cone'
  | 'white'
  | 'barrier'
  | 'amber'
  | 'coin';

export type PartShape =
  | { type: 'box'; size: [number, number, number] }
  | { type: 'wheel'; radius: number; width: number }
  | { type: 'cone'; radius: number; height: number }
  | { type: 'cylinder'; radius: number; height: number }
  | { type: 'sphere'; radius: number };

export interface PartDef {
  kind: ObstacleKind;
  shape: PartShape;
  material: PartMaterial;
  /** One instance per offset, per vehicle. */
  offsets: [number, number, number][];
}

const mirrorX = (x: number, y: number, z: number): [number, number, number][] => [
  [-x, y, z],
  [x, y, z],
];

function car(kind: ObstacleKind, length: number, width: number, bodyH: number, cabinLen: number, cabinShift: number): PartDef[] {
  const halfL = length / 2;
  const wheelR = 0.33;
  const axle = halfL - 0.85;
  const top = wheelR + bodyH;
  return [
    { kind, shape: { type: 'box', size: [width, bodyH, length] }, material: 'paint', offsets: [[0, wheelR + bodyH / 2, 0]] },
    { kind, shape: { type: 'box', size: [width * 0.86, 0.46, cabinLen] }, material: 'paint', offsets: [[0, top + 0.23, cabinShift]] },
    { kind, shape: { type: 'box', size: [width * 0.8, 0.34, 0.04] }, material: 'glass', offsets: [[0, top + 0.24, cabinShift + cabinLen / 2 + 0.01]] },
    { kind, shape: { type: 'box', size: [width * 0.88, 0.04, cabinLen * 0.9] }, material: 'glass', offsets: [[0, top + 0.47, cabinShift]] },
    { kind, shape: { type: 'box', size: [0.4, 0.12, 0.05] }, material: 'tail', offsets: mirrorX(width / 2 - 0.3, top - 0.12, halfL + 0.01) },
    { kind, shape: { type: 'box', size: [0.16, 0.1, 0.05] }, material: 'blinkerL', offsets: [[-width / 2 + 0.06, top - 0.12, halfL + 0.02]] },
    { kind, shape: { type: 'box', size: [0.16, 0.1, 0.05] }, material: 'blinkerR', offsets: [[width / 2 - 0.06, top - 0.12, halfL + 0.02]] },
    {
      kind,
      shape: { type: 'wheel', radius: wheelR, width: 0.24 },
      material: 'tire',
      offsets: [...mirrorX(width / 2 - 0.06, wheelR, axle), ...mirrorX(width / 2 - 0.06, wheelR, -axle)],
    },
  ];
}

export const PARTS: PartDef[] = [
  ...car('sedan', 4.3, 1.84, 0.62, 2.1, 0.2),
  ...car('coupe', 3.9, 1.76, 0.5, 1.6, 0.35),
  // Truck: cab at the front, cargo box behind.
  { kind: 'truck', shape: { type: 'box', size: [2.4, 2.7, 6.6] }, material: 'paint', offsets: [[0, 1.9, 1.25]] },
  { kind: 'truck', shape: { type: 'box', size: [2.3, 1.9, 2.0] }, material: 'dark', offsets: [[0, 1.45, -3.35]] },
  { kind: 'truck', shape: { type: 'box', size: [2.3, 0.35, 9.0] }, material: 'dark', offsets: [[0, 0.62, 0]] },
  { kind: 'truck', shape: { type: 'box', size: [2.3, 0.1, 0.04] }, material: 'reflector', offsets: [[0, 0.72, 4.57]] },
  { kind: 'truck', shape: { type: 'box', size: [0.3, 0.16, 0.05] }, material: 'tail', offsets: mirrorX(0.95, 0.95, 4.58) },
  {
    kind: 'truck',
    shape: { type: 'wheel', radius: 0.48, width: 0.36 },
    material: 'tire',
    offsets: [...mirrorX(1.05, 0.48, 3.4), ...mirrorX(1.05, 0.48, 2.2), ...mirrorX(1.05, 0.48, -3.3)],
  },
  // Traffic cone.
  { kind: 'cone', shape: { type: 'cone', radius: 0.3, height: 0.78 }, material: 'cone', offsets: [[0, 0.39, 0]] },
  { kind: 'cone', shape: { type: 'cylinder', radius: 0.19, height: 0.12 }, material: 'white', offsets: [[0, 0.46, 0]] },
  { kind: 'cone', shape: { type: 'box', size: [0.62, 0.04, 0.62] }, material: 'cone', offsets: [[0, 0.02, 0]] },
  // Road barrier with a flashing lamp.
  { kind: 'barrier', shape: { type: 'box', size: [2.05, 0.42, 0.18] }, material: 'barrier', offsets: [[0, 0.82, 0]] },
  { kind: 'barrier', shape: { type: 'box', size: [1.95, 0.12, 0.19] }, material: 'white', offsets: [[0, 0.82, 0]] },
  { kind: 'barrier', shape: { type: 'box', size: [0.08, 0.66, 0.36] }, material: 'dark', offsets: mirrorX(0.85, 0.33, 0) },
  { kind: 'barrier', shape: { type: 'sphere', radius: 0.11 }, material: 'amber', offsets: mirrorX(0.8, 1.14, 0) },
  { kind: 'coin', shape: { type: 'cylinder', radius: 0.38, height: 0.1 }, material: 'coin', offsets: [[0, 0.72, 0]] },
];
