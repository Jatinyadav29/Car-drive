import { ROSTER, STARTER, STORAGE_KEYS, type CarId } from '../config';
import { loadJSON, saveJSON } from '../engine/storage';

export type Paints = Partial<Record<CarId, string>>;

export function readGarage() {
  const saved = loadJSON<{ selectedCar?: unknown; paints?: unknown }>(STORAGE_KEYS.garage, {});
  const selectedCar = ROSTER.find(car => car.id === saved.selectedCar)?.id ?? STARTER.id;
  const paints: Paints = {};
  if (saved.paints && typeof saved.paints === 'object') {
    for (const { id } of ROSTER) {
      const color = (saved.paints as Paints)[id];
      if (validPaint(color)) paints[id] = color;
    }
  }
  return { selectedCar, paints };
}

export function validPaint(color: unknown): color is string {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
}

export function saveGarage(selectedCar: CarId, paints: Paints) {
  saveJSON(STORAGE_KEYS.garage, { selectedCar, paints });
}
