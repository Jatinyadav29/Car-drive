import { describe, expect, it } from 'vitest';
import { LANE_CENTERS, LIVES, PLAYER, ROAD, SCORING } from '../config';
import { difficultyAt, difficultyParams } from './difficulty';
import { Game } from './game';
import { createRng } from './math';
import { occupiesLane } from './traffic';
import type { InputState, Obstacle } from './types';

const DT = 1 / 60;
const idle: InputState = { steer: 0, throttle: false, brake: false, nitro: false };

function clearTraffic(g: Game) {
  for (const o of g.obstacles) o.active = false;
}

function placeObstacle(g: Game, patch: Partial<Obstacle>) {
  const o = g.obstacles.find((x) => !x.active)!;
  Object.assign(o, {
    active: true,
    kind: 'barrier',
    moving: false,
    lane: 1,
    x: 0,
    z: -30,
    speed: 0,
    halfWidth: 1,
    halfLength: 0.3,
    passed: false,
    hit: false,
    laneChange: 'none',
    toLane: 1,
    ...patch,
  });
  return o;
}

/** Steps until the obstacle has passed, removing any newly spawned traffic. */
function driveUntilPassed(g: Game, o: Obstacle, input = idle) {
  for (let i = 0; i < 600 && o.active && !o.passed && g.phase === 'playing'; i++) {
    g.step(DT, input);
    for (const other of g.obstacles) if (other !== o) other.active = false;
  }
}

describe('difficulty', () => {
  it('ramps monotonically from 0 to 1', () => {
    let prev = -1;
    for (let d = 0; d <= 10000; d += 250) {
      const level = difficultyAt(d);
      expect(level).toBeGreaterThanOrEqual(prev);
      prev = level;
    }
    expect(difficultyAt(0)).toBe(0);
    expect(difficultyAt(1e6)).toBe(1);
  });

  it('gets denser, faster and unlocks features', () => {
    const easy = difficultyParams(0);
    const hard = difficultyParams(1);
    expect(hard.rowGap).toBeLessThan(easy.rowGap);
    expect(hard.flowSpeed).toBeGreaterThan(easy.flowSpeed);
    expect(hard.cruiseSpeed).toBeGreaterThan(easy.cruiseSpeed);
    expect(easy.trucks || easy.workZones || easy.laneChangers).toBe(false);
    expect(hard.trucks && hard.workZones && hard.laneChangers).toBe(true);
  });
});

describe('traffic generation', () => {
  it('never blocks every lane in front of the player', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const g = new Game(seed);
      g.start();
      const rng = createRng(seed * 7);
      let input = idle;
      for (let frame = 0; frame < 60 * 60 * 4; frame++) {
        if (frame % 90 === 0) {
          input = { steer: 0, throttle: rng.chance(0.5), brake: rng.chance(0.2), nitro: rng.chance(0.3) };
        }
        g.player.lives = 99; // survive to see the late game
        g.step(DT, input);
        const active = g.obstacles.filter((o) => o.active && o.z < -6);
        for (const a of active) {
          const lanes = new Set<number>();
          for (const b of active) {
            const window = a.halfLength + b.halfLength + g.player.halfLength * 2;
            if (Math.abs(a.z - b.z) < window) {
              for (let l = 0; l < ROAD.laneCount; l++) if (occupiesLane(b, l)) lanes.add(l);
            }
          }
          if (lanes.size >= ROAD.laneCount) {
            throw new Error(`wall at z=${a.z.toFixed(1)} seed=${seed} frame=${frame}`);
          }
        }
      }
      expect(g.stats.distance).toBeGreaterThan(5000);
    }
  });

  it('spawns more obstacles later in the run', () => {
    const g = new Game(11);
    g.start();
    const countAt = () => g.obstacles.filter((o) => o.active).length;
    let early = 0;
    let late = 0;
    for (let frame = 0; frame < 60 * 60 * 5; frame++) {
      g.player.lives = 99;
      g.step(DT, { ...idle, throttle: true });
      if (frame > 60 * 10 && frame < 60 * 40) early += countAt();
      if (frame > 60 * 260) late += countAt();
    }
    expect(late / (60 * 40)).toBeGreaterThan(early / (60 * 30));
  });
});

describe('player', () => {
  it('cruises without input and goes faster with throttle and nitro', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    for (let i = 0; i < 600; i++) g.step(DT, idle);
    expect(g.player.speed).toBeCloseTo(difficultyParams(g.level).cruiseSpeed, 0);
    for (let i = 0; i < 600; i++) g.step(DT, { ...idle, throttle: true });
    const throttle = g.player.speed;
    for (let i = 0; i < 120; i++) g.step(DT, { ...idle, nitro: true });
    expect(g.player.speed).toBeGreaterThan(throttle);
    expect(g.player.nitro).toBeLessThan(1);
  });

  it('emits a shift event for an accepted manual gear change', () => {
    const g = new Game(1);
    g.start();
    g.shiftMode = 'manual';
    g.drivetrain.gear = 2;
    g.drivetrain.shiftTimer = 0;
    g.player.speed = 30;
    const shifts: { from: number; to: number; direction: -1 | 1 }[] = [];
    g.on((e) => {
      if (e.type === 'shift') shifts.push({ from: e.from, to: e.to, direction: e.direction });
    });
    expect(g.requestShift(1)).toBe(true);
    expect(shifts).toEqual([{ from: 2, to: 3, direction: 1 }]);
  });

  it('snaps to the swiped lane', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    g.requestLane(1);
    for (let i = 0; i < 120; i++) {
      g.step(DT, idle);
      clearTraffic(g);
    }
    expect(g.player.x).toBeCloseTo(LANE_CENTERS[2], 2);
    g.requestLane(-1);
    g.requestLane(-1);
    for (let i = 0; i < 180; i++) {
      g.step(DT, idle);
      clearTraffic(g);
    }
    expect(g.player.x).toBeCloseTo(LANE_CENTERS[0], 2);
  });

  it('pauses and resumes', () => {
    const g = new Game(1);
    g.start();
    g.step(DT, idle);
    const d = g.stats.distance;
    g.pause();
    for (let i = 0; i < 60; i++) g.step(DT, idle);
    expect(g.stats.distance).toBe(d);
    g.resume();
    g.step(DT, idle);
    expect(g.stats.distance).toBeGreaterThan(d);
  });
});

describe('scoring and collisions', () => {
  it('awards a near miss and builds a combo multiplier', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const events: string[] = [];
    g.on((e) => events.push(e.type));
    // Obstacle in the next lane, bodies about 0.5 m apart.
    const x = g.player.halfWidth + 1 + 0.5;
    const o = placeObstacle(g, { x, lane: 2, z: -20 });
    const before = g.stats.score;
    driveUntilPassed(g, o);
    expect(events).toContain('nearMiss');
    expect(g.combo).toBe(1);
    expect(g.multiplier).toBe(1 + SCORING.comboStep);
    expect(g.stats.score - before).toBeGreaterThanOrEqual(SCORING.nearMissPoints);
  });

  it('counts a fast next-lane overtake as a cheaper close pass', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    g.player.speed = SCORING.closePassMinSpeed + 5;
    const events: { close: boolean; points: number }[] = [];
    g.on((e) => e.type === 'nearMiss' && events.push(e));
    const o = placeObstacle(g, { x: LANE_CENTERS[2], lane: 2, z: -20, halfWidth: 0.92 });
    driveUntilPassed(g, o, { ...idle, throttle: true });
    expect(events).toHaveLength(1);
    expect(events[0].close).toBe(true);
    expect(events[0].points).toBeLessThan(SCORING.nearMissPoints * g.multiplier);
  });

  it('does not count wide passes as near misses', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const o = placeObstacle(g, { x: 8, lane: 2, z: -20 });
    driveUntilPassed(g, o);
    expect(g.combo).toBe(0);
  });

  it('expires the combo after the window', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const o = placeObstacle(g, { x: g.player.halfWidth + 1.4, lane: 2, z: -20 });
    driveUntilPassed(g, o);
    expect(g.combo).toBe(1);
    for (let i = 0; i < 60 * (SCORING.comboWindow + 0.5); i++) {
      g.step(DT, idle);
      clearTraffic(g);
    }
    expect(g.combo).toBe(0);
    expect(g.multiplier).toBe(1);
  });

  it('loses a life on contact, is briefly invulnerable, and ends after max hits', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const events: string[] = [];
    g.on((e) => events.push(e.type));
    for (let hit = 1; hit <= LIVES.max; hit++) {
      g.player.invuln = 0;
      g.player.x = 0;
      g.player.vx = 0;
      const o = placeObstacle(g, { x: 0, z: -12 });
      driveUntilPassed(g, o);
      expect(g.player.lives).toBe(LIVES.max - hit);
    }
    expect(g.phase).toBe('over');
    expect(events.filter((e) => e === 'hit')).toHaveLength(LIVES.max);
    expect(events).toContain('gameOver');
    expect(g.stats.topSpeed).toBeGreaterThan(PLAYER.attractSpeed * 0.9);
  });
});
