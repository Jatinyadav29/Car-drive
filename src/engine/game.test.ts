import { describe, expect, it } from 'vitest';
import { DAMAGE, LANE_CENTERS, MODES, PERFORMANCE, PLAYER, ROAD, SCORING } from '../config';
import { difficultyAt, difficultyParams } from './difficulty';
import { comboTier, Game } from './game';
import { InputLog } from './inputLog';
import { capabilitiesFor } from './capabilities';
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
  it('forces two-way traffic in Two-Way mode independent of difficulty', () => {
    const g = new Game(9);
    g.start('easy', 'twoWay');
    expect(g.params.twoWay).toBe(true);
    g.start('easy', 'endless');
    expect(g.params.twoWay).toBe(false);
  });

  it('ends Time Attack at its configured duration', () => {
    const g = new Game(9);
    g.start('easy', 'timeAttack');
    let gameOvers = 0;
    g.on((e) => { if (e.type === 'gameOver') gameOvers++; });
    for (let i = 0; i < Math.ceil(MODES.timeAttackSeconds / DT) + 10 && g.phase === 'playing'; i++) {
      g.player.damage = 0;
      g.step(DT, idle);
    }
    expect(g.phase).toBe('over');
    expect(g.stats.duration).toBeGreaterThanOrEqual(MODES.timeAttackSeconds);
    expect(g.stats.duration).toBeLessThan(MODES.timeAttackSeconds + 0.1);
    expect(gameOvers).toBe(1);
  });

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

  it('applies the four preset profiles and enables two-way traffic on Hard+', () => {
    const easy = difficultyParams(0, 'easy');
    const normal = difficultyParams(0, 'normal');
    const hard = difficultyParams(0, 'hard');
    const insane = difficultyParams(0, 'insane');
    expect(easy.rowGap).toBeGreaterThan(normal.rowGap);
    expect(hard.rowGap).toBeLessThan(normal.rowGap);
    expect(insane.rowGap).toBeLessThan(hard.rowGap);
    expect(easy.flowSpeed).toBeLessThan(normal.flowSpeed);
    expect(insane.flowSpeed).toBeGreaterThan(hard.flowSpeed);
    expect(easy.twoWay || normal.twoWay).toBe(false);
    expect(hard.twoWay && insane.twoWay).toBe(true);
  });
});

describe('traffic generation', () => {
  it('spawns oncoming vehicles for Hard and Insane', () => {
    for (const preset of ['hard', 'insane'] as const) {
      const g = new Game(317);
      g.start(preset);
      for (let frame = 0; frame < 60 * 25; frame++) {
        g.player.damage = 0;
        g.step(DT, idle);
      }
      expect(g.obstacles.some((o) => o.active && o.moving && o.speed < 0), preset);
    }
  });

  it('keeps two-way rows within the view as their closing speed rises', () => {
    const g = new Game(11);
    g.start('insane');
    for (let frame = 0; frame < 60 * 20; frame++) {
      g.player.damage = 0;
      g.step(DT, idle);
      expect(g.obstacles.filter((o) => o.active && o.z < -ROAD.viewAhead * 3)).toHaveLength(0);
    }
    expect(g.obstacles.some((o) => o.active && o.speed < 0)).toBe(true);
  });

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
        g.player.damage = 0; // survive to see the late game
        g.step(DT, input);
        const active = g.obstacles.filter((o) => o.active && o.kind !== 'coin' && o.z < -6);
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
      g.player.damage = 0;
      g.step(DT, { ...idle, throttle: true });
      if (frame > 60 * 10 && frame < 60 * 40) early += countAt();
      if (frame > 60 * 260) late += countAt();
    }
    expect(late / (60 * 40)).toBeGreaterThan(early / (60 * 30));
  });
});

describe('player', () => {
  it('derives stronger engine, nitro and handling capabilities from upgrade levels', () => {
    const base = capabilitiesFor({ engine: 0, nitro: 0, handling: 0 });
    const upgraded = capabilitiesFor({ engine: 2, nitro: 3, handling: 4 });
    expect(upgraded.acceleration).toBeGreaterThan(base.acceleration);
    expect(upgraded.nitroSpeed).toBeGreaterThan(base.nitroSpeed);
    expect(upgraded.nitroDrainPerSec).toBeLessThan(base.nitroDrainPerSec);
    expect(upgraded.lateralResponse).toBeGreaterThan(base.lateralResponse);
  });

  it('reduces lateral grip in rain', () => {
    const dry = new Game(44);
    const wet = new Game(44);
    dry.start('normal', 'endless', 'dry');
    wet.start('normal', 'endless', 'rain');
    for (let i = 0; i < 24; i++) {
      dry.step(DT, { ...idle, steer: 1 });
      wet.step(DT, { ...idle, steer: 1 });
    }
    expect(Math.abs(wet.player.vx)).toBeLessThan(Math.abs(dry.player.vx));
    expect(Math.abs(wet.player.x)).toBeLessThan(Math.abs(dry.player.x));
  });

  it('replays a saved input stream with the same seeded traffic and player state', () => {
    const seed = 452;
    const original = new Game(seed);
    original.start('normal', 'endless', 'rain');
    for (let i = 0; i < 120; i++) {
      const recorded = { ...idle, steer: i % 80 < 40 ? -1 : 1, throttle: i % 3 === 0, nitro: i > 70 };
      original.step(PERFORMANCE.simulationStep, recorded);
    }

    const inputs = InputLog.fromSnapshot(original.inputLog.snapshot());
    const replay = new Game(seed);
    replay.start('normal', 'endless', 'rain');
    for (let i = 0; i < inputs.length; i++) replay.step(PERFORMANCE.simulationStep, inputs.at(i)!);

    expect(replay.stats.distance).toBeCloseTo(original.stats.distance, 8);
    expect(replay.stats.score).toBeCloseTo(original.stats.score, 8);
    expect(replay.player.x).toBeCloseTo(original.player.x, 8);
    expect(replay.obstacles.filter((o) => o.active).map((o) => [o.kind, o.lane, o.x, o.z, o.speed]))
      .toEqual(original.obstacles.filter((o) => o.active).map((o) => [o.kind, o.lane, o.x, o.z, o.speed]));
  });

  it('logs each fixed-tick input and produces the same run at different render rates', () => {
    const a = new Game(123);
    const b = new Game(123);
    a.start();
    b.start();
    const drive = { ...idle, steer: 1, throttle: true, nitro: true };
    for (let i = 0; i < 60; i++) a.step(1 / 30, drive);
    for (let i = 0; i < 240; i++) b.step(1 / 120, drive);
    expect(a.runTick).toBe(120);
    expect(b.runTick).toBe(120);
    expect(a.inputLog.length).toBe(120);
    expect(a.inputLog.at(0)).toEqual(drive);
    expect(a.inputLog.at(119)).toEqual(drive);
    expect(a.inputLog.snapshot()).toEqual(b.inputLog.snapshot());
    expect(a.stats.distance).toBeCloseTo(b.stats.distance, 8);
    expect(a.stats.score).toBeCloseTo(b.stats.score, 8);
    expect(a.player.x).toBeCloseTo(b.player.x, 8);
  });

  it('keeps simulation time paused and does not log paused inputs', () => {
    const g = new Game(7);
    g.start();
    g.step(PERFORMANCE.simulationStep, idle);
    const tick = g.runTick;
    const logged = g.inputLog.length;
    g.pause();
    g.step(0.5, { ...idle, nitro: true });
    expect(g.runTick).toBe(tick);
    expect(g.inputLog.length).toBe(logged);
    g.resume();
    g.step(PERFORMANCE.simulationStep, idle);
    expect(g.runTick).toBe(tick + 1);
  });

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
  it('collects a coin without taking collision damage', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const events: number[] = [];
    g.on((e) => { if (e.type === 'coin') events.push(e.amount); });
    const coin = placeObstacle(g, { kind: 'coin', halfWidth: 0.42, halfLength: 0.12, x: 0, z: -20 });
    driveUntilPassed(g, coin);
    expect(g.stats.coins).toBe(1);
    expect(g.player.damage).toBe(0);
    expect(events).toEqual([1]);
    expect(coin.active).toBe(false);
  });

  it('advances combo feedback through named tiers up to the multiplier cap', () => {
    expect([comboTier(1), comboTier(4), comboTier(8), comboTier(12)]).toEqual(['Warmup', 'Flow', 'Surge', 'Afterburn']);
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const tiers: string[] = [];
    g.on((e) => { if (e.type === 'nearMiss') tiers.push(e.tier); });
    for (let i = 0; i < 16; i++) {
      const o = placeObstacle(g, { x: g.player.halfWidth + 1.5, lane: 2, z: -20 });
      driveUntilPassed(g, o);
      clearTraffic(g);
      g.comboTimer = SCORING.comboWindow;
    }
    expect(tiers.at(-1)).toBe('Afterburn');
    expect(g.multiplier).toBe(SCORING.maxMultiplier);
  });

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

  it('scales damage with impact speed and ends the run at full damage', () => {
    const g = new Game(1);
    g.start();
    clearTraffic(g);
    const hits: { damage: number; totalDamage: number; impactSpeed: number }[] = [];
    g.on((e) => { if (e.type === 'hit') hits.push(e); });
    g.player.speed = 28;
    driveUntilPassed(g, placeObstacle(g, { x: 0, z: -12, speed: 0 }));
    const lowImpact = hits[0].damage;
    clearTraffic(g);
    g.player.speed = 55;
    g.player.invuln = 0;
    driveUntilPassed(g, placeObstacle(g, { x: 0, z: -12, speed: -8 }));
    expect(hits[1].impactSpeed).toBeGreaterThan(hits[0].impactSpeed);
    expect(hits[1].damage).toBeGreaterThan(lowImpact);
    clearTraffic(g);
    while (g.phase === 'playing') {
      g.player.invuln = 0;
      g.player.x = 0;
      g.player.vx = 0;
      g.player.speed = 55;
      driveUntilPassed(g, placeObstacle(g, { x: 0, z: -12, speed: 0 }));
      clearTraffic(g);
    }
    expect(g.player.damage).toBeGreaterThanOrEqual(DAMAGE.wreckAt);
    expect(hits.length).toBeGreaterThan(2);
    expect(g.phase).toBe('over');
    expect(g.stats.topSpeed).toBeGreaterThan(PLAYER.attractSpeed * 0.9);
  });
});
