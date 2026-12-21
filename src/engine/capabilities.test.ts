import { describe, expect, it } from 'vitest';
import { kmh, PLAYER, ROAD, TRAFFIC, PROFILES as cars, ROSTER } from '../config';
import {
  laneShiftDistance,
  lateralSpeedAt,
  playerCapabilities,
  type CarCapabilities,
} from './capabilities';
import type { DifficultyParams } from './difficulty';
import { Game } from './game';
import { createRng } from './math';
import { occupiesLane } from './traffic';
import type { InputState } from './types';

const DT = 1 / 60;
const idle: InputState = { steer: 0, throttle: false, brake: false, nitro: false };

/**
 * Stand-ins for the cars M2/M3 will add: the current car, a much faster one,
 * one that steers sluggishly, and one whose brake floor sits close to traffic.
 */
const PROFILES: Record<string, CarCapabilities> = {
  default: playerCapabilities(),
  fast: { ...playerCapabilities(), topSpeed: kmh(340), lateralSpeedHigh: 17 },
  sluggish: { ...playerCapabilities(), topSpeed: kmh(240), lateralSpeedLow: 7, lateralSpeedHigh: 9 },
  lowBrake: { ...playerCapabilities(), minSpeedOverFlow: 1.08 },
};

interface SpawnerInternals {
  spawnRow(params: DifficultyParams): void;
  lastRowZ: number;
  lastFreeLane: number;
}

/** Records, for every row the spawner places, the room it left and the lanes the free lane moved. */
function recordRows(g: Game) {
  const t = g.traffic as unknown as SpawnerInternals;
  const rows: { gap: number; shift: number }[] = [];
  const original = t.spawnRow.bind(t);
  t.spawnRow = (params) => {
    const prevZ = t.lastRowZ;
    const prevLane = t.lastFreeLane;
    original(params);
    if (t.lastRowZ !== prevZ) rows.push({ gap: prevZ - t.lastRowZ, shift: Math.abs(t.lastFreeLane - prevLane) });
  };
  return rows;
}

function randomInput(rng: ReturnType<typeof createRng>): InputState {
  return { steer: 0, throttle: rng.chance(0.5), brake: rng.chance(0.2), nitro: rng.chance(0.3) };
}

describe('car capabilities', () => {
  it('derives the default car from PLAYER', () => {
    const caps = playerCapabilities();
    expect(caps.topSpeed).toBe(PLAYER.nitroSpeed);
    expect(caps.lateralSpeedHigh).toBe(PLAYER.lateralSpeedHigh);
    expect(caps.minSpeedOverFlow).toBe(PLAYER.brakeSpeedOverFlow);
    expect(caps.minSpeedOverFlow).toBeGreaterThan(1);
  });

  it('scales lateral speed with forward speed, capped at top speed', () => {
    const caps = PROFILES.default;
    expect(lateralSpeedAt(caps, 0)).toBe(caps.lateralSpeedLow);
    expect(lateralSpeedAt(caps, caps.topSpeed)).toBe(caps.lateralSpeedHigh);
    expect(lateralSpeedAt(caps, caps.topSpeed * 2)).toBe(caps.lateralSpeedHigh);
  });

  it('needs more room to change lanes for faster or worse-steering cars', () => {
    const d = (c: CarCapabilities) => laneShiftDistance(c, 1, ROAD.laneWidth);
    expect(d(PROFILES.fast)).toBeGreaterThan(d(PROFILES.default));
    expect(d(PROFILES.sluggish)).toBeGreaterThan(d(PROFILES.default));
    expect(laneShiftDistance(PROFILES.default, 2, ROAD.laneWidth)).toBeCloseTo(2 * d(PROFILES.default));
    expect(laneShiftDistance(PROFILES.default, 0, ROAD.laneWidth)).toBe(0);
  });

  it('drives the player: nitro reaches the car top speed, brake holds its floor', () => {
    const g = new Game(1);
    const boostFor = (seconds: number) => {
      let peak = 0;
      for (let i = 0; i < 60 * seconds; i++) {
        g.step(DT, { ...idle, nitro: true });
        g.player.nitro = 1;
        peak = Math.max(peak, g.player.speed);
        for (const o of g.obstacles) o.active = false;
      }
      return peak;
    };
    g.start(PROFILES.sluggish);
    expect(boostFor(12)).toBeCloseTo(PROFILES.sluggish.topSpeed, 1);
    g.start(PROFILES.default);
    expect(boostFor(12)).toBeCloseTo(PROFILES.default.topSpeed, 1);
    // Caps are a ceiling, not a promise: a car whose engine can't reach
    // them (2.4: nitro is cut by the rev limiter) tops out where its physics does.
    g.start(PROFILES.fast);
    const peak = boostFor(12);
    expect(peak).toBeLessThan(PROFILES.fast.topSpeed);
    expect(peak).toBeGreaterThanOrEqual(PROFILES.default.topSpeed - 0.1);

    g.start(PROFILES.lowBrake);
    for (let i = 0; i < 60 * 12; i++) {
      g.step(DT, { ...idle, brake: true });
      for (const o of g.obstacles) o.active = false;
    }
    expect(g.player.speed).toBeCloseTo(g.params.flowSpeed * PROFILES.lowBrake.minSpeedOverFlow, 1);
  });

  it('keeps the car between runs until a new one is passed in', () => {
    const g = new Game(1);
    g.start(PROFILES.fast);
    g.toMenu();
    expect(g.capabilities.topSpeed).toBe(PROFILES.fast.topSpeed);
    g.start();
    expect(g.capabilities.topSpeed).toBe(PROFILES.default.topSpeed);
  });
});

describe('spawner fairness per car (ADR-008)', () => {
  const cases = [
    ...Object.entries(PROFILES).map(([name, caps]) => ({ name, caps, start: (g: Game) => g.start(caps) })),
    ...ROSTER.map(({ id }) => ({ name: id, caps: playerCapabilities(cars[id]), start: (g: Game) => g.startCar(id) })),
  ];
  for (const { name, caps, start } of cases) {
    it(`${name}: leaves room to reach every moved free lane at top speed`, () => {
      const g = new Game(3);
      start(g);
      const rows = recordRows(g);
      const rng = createRng(5);
      let input = idle;
      for (let frame = 0; frame < 60 * 60 * 3; frame++) {
        if (frame % 90 === 0) input = randomInput(rng);
        g.player.lives = 99;
        g.player.damage = 0;
        g.step(DT, input);
      }
      const shifted = rows.filter((r) => r.shift > 0);
      expect(shifted.length).toBeGreaterThan(20);
      for (const r of shifted) {
        const needed = laneShiftDistance(caps, r.shift, ROAD.laneWidth) * TRAFFIC.laneShiftSafety;
        expect(r.gap).toBeGreaterThanOrEqual(needed - 1e-6);
      }
    });

    it(`${name}: never blocks every lane in front of the player`, () => {
      for (let seed = 1; seed <= 6; seed++) {
        const g = new Game(seed);
        start(g);
        const rng = createRng(seed * 13);
        let input = idle;
        // 4 minutes covers the whole difficulty ramp (every feature unlocked).
        for (let frame = 0; frame < 60 * 60 * 4; frame++) {
          if (frame % 90 === 0) input = randomInput(rng);
          g.player.lives = 99;
          g.player.damage = 0;
          g.step(DT, input);
          const active = g.obstacles.filter((o) => o.active && o.kind !== 'coin' && o.z < -6);
          for (const a of active) {
            const lanes = new Set<number>();
            for (const b of active) {
              if (Math.abs(a.z - b.z) < a.halfLength + b.halfLength + g.player.halfLength * 2) {
                for (let l = 0; l < ROAD.laneCount; l++) if (occupiesLane(b, l)) lanes.add(l);
              }
            }
            if (lanes.size >= ROAD.laneCount) throw new Error(`${name}: wall seed=${seed} frame=${frame}`);
          }
        }
        expect(g.level).toBe(1);
      }
    });
  }

  it('gives a faster car wider gaps where the free lane moves', () => {
    const minShiftGap = (caps: CarCapabilities) => {
      const g = new Game(9);
      g.start(caps);
      const rows = recordRows(g);
      for (let frame = 0; frame < 60 * 60 * 3; frame++) {
        g.player.lives = 99;
        g.player.damage = 0;
        g.step(DT, { ...idle, throttle: true });
      }
      return Math.min(...rows.filter((r) => r.shift > 0).map((r) => r.gap));
    };
    expect(minShiftGap(PROFILES.fast)).toBeGreaterThan(minShiftGap(PROFILES.default));
  });
});
