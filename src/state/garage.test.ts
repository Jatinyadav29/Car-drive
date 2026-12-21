import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../config';
import { readGarage, saveGarage } from './garage';

describe('garage storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('restores only known cars and six-digit hex colours', () => {
    const data = { selectedCar: 'removed', paints: {
      'bmw-m4': '#01AFdc', 'blue-train': '#444', 'audi-rs7-keyvany': 123, unknown: '#001122',
    } };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(data) });
    expect(readGarage()).toEqual({ selectedCar: 'blue-train', paints: { 'bmw-m4': '#01AFdc' } });
  });

  it('round-trips the selected car independently of scores and settings', () => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => items.get(k), setItem: (k: string, v: string) => items.set(k, v) });
    saveGarage('bmw-m4', { 'blue-train': '#441122' });
    expect([...items.keys()]).toEqual([STORAGE_KEYS.garage]);
    expect(readGarage()).toEqual({ selectedCar: 'bmw-m4', paints: { 'blue-train': '#441122' } });
  });

  it('keeps a fresh garage usable when storage fails', () => {
    const denied = () => { throw new Error('Storage unavailable'); };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied });
    expect(readGarage()).toEqual({ selectedCar: 'blue-train', paints: {} });
    expect(() => saveGarage('bmw-m4', {})).not.toThrow();
  });
});
