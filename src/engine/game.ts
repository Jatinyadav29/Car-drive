import {
  CAMERA,
  COLLISION,
  COINS,
  DAMAGE,
  LANE_CENTERS,
  MODES,
  NITRO,
  PERFORMANCE,
  PLAYER,
  ROAD,
  ROAD_HALF_WIDTH,
  SCORING,
  WEATHER,
} from '../config';
import { difficultyAt, difficultyParams, type DifficultyParams, type DifficultyPreset } from './difficulty';
import { approach, clamp, createRng, damp, lerp, type Rng } from './math';
import { Traffic } from './traffic';
import { InputLog } from './inputLog';
import { capabilitiesFor, DEFAULT_UPGRADES, type CarCapabilities } from './capabilities';
import type { GameEvent, GameMode, InputState, Obstacle, Phase, PlayerState, RunStats, Weather } from './types';

type Listener = (event: GameEvent) => void;

export function comboTier(combo: number): 'Warmup' | 'Flow' | 'Surge' | 'Afterburn' {
  if (combo >= 12) return 'Afterburn';
  if (combo >= 8) return 'Surge';
  if (combo >= 4) return 'Flow';
  return 'Warmup';
}

const freshPlayer = (): PlayerState => ({
  x: 0,
  vx: 0,
  speed: PLAYER.attractSpeed,
  steer: 0,
  nitro: 1,
  boosting: false,
  braking: false,
  damage: 0,
  invuln: 0,
  shake: 0,
  flash: 0,
  halfWidth: PLAYER.halfWidth,
  halfLength: PLAYER.halfLength,
});

const freshStats = (): RunStats => ({
  score: 0,
  distance: 0,
  topSpeed: 0,
  nearMisses: 0,
  bestCombo: 0,
  coins: 0,
  duration: 0,
});

/**
 * Framework-free fixed-step simulation, deterministic for a given seed and
 * recorded input sequence.
 */
export class Game {
  phase: Phase = 'menu';
  player: PlayerState = freshPlayer();
  stats: RunStats = freshStats();
  combo = 0;
  comboTimer = 0;
  multiplier = 1;
  /** Total time simulated (drives animation even in menus). */
  time = 0;
  /** Distance scrolled including attract mode, for scenery. */
  scroll = 0;
  level = 0;
  params: DifficultyParams = difficultyParams(0);
  preset: DifficultyPreset = 'normal';
  mode: GameMode = 'endless';
  weather: Weather = 'dry';
  capabilities: CarCapabilities = capabilitiesFor(DEFAULT_UPGRADES);
  /** Lane chosen by a swipe; null when steering manually. */
  laneTarget: number | null = null;
  readonly inputLog = new InputLog();
  simulationTick = 0;
  runTick = 0;
  private accumulator = 0;

  private readonly rng: Rng;
  readonly seed: number;
  readonly traffic: Traffic;
  private listeners = new Set<Listener>();

  constructor(seed = Date.now()) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.traffic = new Traffic(this.rng);
  }

  get obstacles(): readonly Obstacle[] {
    return this.traffic.pool;
  }

  on(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: GameEvent) {
    for (const l of this.listeners) l(event);
  }

  /** Called once the car model is measured. */
  setCarSize(halfWidth: number, halfLength: number) {
    this.player.halfWidth = halfWidth;
    this.player.halfLength = halfLength;
  }

  start(
    preset: DifficultyPreset = this.preset,
    mode: GameMode = this.mode,
    weather: Weather = this.weather,
    capabilities: CarCapabilities = this.capabilities,
  ) {
    this.preset = preset;
    this.mode = mode;
    this.weather = weather;
    this.capabilities = capabilities;
    this.rng.reset(this.seed);
    const { halfWidth, halfLength } = this.player;
    this.player = { ...freshPlayer(), halfWidth, halfLength, speed: PLAYER.attractSpeed };
    this.stats = freshStats();
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.laneTarget = null;
    this.accumulator = 0;
    this.simulationTick = 0;
    this.runTick = 0;
    this.inputLog.reset();
    this.level = 0;
    this.params = difficultyParams(0, this.preset, this.mode === 'twoWay');
    this.traffic.reset();
    this.phase = 'playing';
  }

  toMenu() {
    this.traffic.reset();
    this.phase = 'menu';
    this.player.damage = 0;
    this.player.invuln = 0;
  }

  pause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.accumulator = 0;
    }
  }

  resume() {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  /** Swipe / tap lane change: -1 left, +1 right. */
  requestLane(direction: -1 | 1) {
    if (this.phase !== 'playing') return;
    const base = this.laneTarget ?? this.nearestLane(this.player.x);
    this.laneTarget = clamp(base + direction, 0, ROAD.laneCount - 1);
  }

  nearestLane(x: number) {
    let best = 0;
    for (let i = 1; i < LANE_CENTERS.length; i++) {
      if (Math.abs(LANE_CENTERS[i] - x) < Math.abs(LANE_CENTERS[best] - x)) best = i;
    }
    return best;
  }

  step(rawDt: number, input: InputState) {
    if (this.phase === 'paused') return;
    if (!Number.isFinite(rawDt) || rawDt <= 0) return;
    this.accumulator += Math.min(rawDt, PERFORMANCE.maxFrameDelta);
    let steps = 0;
    while (this.accumulator + 1e-9 >= PERFORMANCE.simulationStep) {
      if (this.phase === 'playing') {
        this.inputLog.append(input);
        this.runTick++;
      }
      this.fixedStep(PERFORMANCE.simulationStep, input);
      this.accumulator -= PERFORMANCE.simulationStep;
      this.simulationTick++;
      steps++;
      if (steps >= 6) {
        this.accumulator = 0;
        break;
      }
    }
  }

  private fixedStep(dt: number, input: InputState) {
    this.time += dt;

    if (this.phase === 'playing') {
      this.level = difficultyAt(this.stats.distance);
      this.params = difficultyParams(this.level, this.preset, this.mode === 'twoWay');
    }

    this.updatePlayer(dt, input);
    this.traffic.update(
      dt,
      this.player.speed,
      this.params,
      this.phase === 'playing',
      (this.capabilities.lateralSpeedHigh / PLAYER.lateralSpeedHigh)
        * (this.weather === 'rain' ? WEATHER.wetLateralSpeed : 1),
      this.capabilities.nitroSpeed,
    );

    if (this.phase === 'playing') {
      this.resolveContacts();
      if (this.phase === 'playing') {
        this.updateScore(dt);
        if (this.mode === 'timeAttack' && this.stats.duration >= MODES.timeAttackSeconds) {
          this.phase = 'over';
          this.emit({ type: 'gameOver' });
        }
      }
    }
  }

  private minSpeed() {
    return this.params.flowSpeed * PLAYER.brakeSpeedOverFlow;
  }

  private updatePlayer(dt: number, input: InputState) {
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt * 1.6);
    p.shake = Math.max(0, p.shake - dt * CAMERA.shakeDecay);

    if (this.phase === 'menu') {
      p.boosting = false;
      p.braking = false;
      p.speed = damp(p.speed, PLAYER.attractSpeed, 1.5, dt);
      const weave = Math.sin(this.time * Math.PI * 2 * PLAYER.attractWeaveHz) * PLAYER.attractWeave;
      const prevX = p.x;
      p.x = damp(p.x, weave, 2, dt);
      p.vx = (p.x - prevX) / dt;
      p.steer = damp(p.steer, clamp(p.vx * 0.5, -1, 1), 6, dt);
      this.scroll += p.speed * dt;
      return;
    }

    if (this.phase === 'over') {
      p.boosting = false;
      p.braking = true;
      p.speed = approach(p.speed, 0, PLAYER.wreckDecel * dt);
      p.vx = damp(p.vx, 0, 6, dt);
      p.x += p.vx * dt;
      p.steer = damp(p.steer, 0, 6, dt);
      this.scroll += p.speed * dt;
      return;
    }

    // Nitro: needs a little charge to start, then burns until released or empty.
    const canBoost = p.boosting ? p.nitro > 0 : p.nitro > NITRO.minToStart;
    p.boosting = input.nitro && canBoost;
    p.nitro = p.boosting
      ? Math.max(0, p.nitro - this.capabilities.nitroDrainPerSec * dt)
      : Math.min(1, p.nitro + this.capabilities.nitroRegenPerSec * dt);
    p.braking = input.brake && !p.boosting;

    const target = p.boosting
      ? this.capabilities.nitroSpeed
      : p.braking
        ? this.minSpeed()
        : input.throttle
          ? this.capabilities.throttleSpeed
          : this.params.cruiseSpeed * this.capabilities.speedMultiplier;
    if (p.speed < target) {
      p.speed = approach(p.speed, target, (p.boosting ? this.capabilities.nitroAcceleration : this.capabilities.acceleration) * dt);
    } else {
      p.speed = approach(p.speed, target, (p.braking ? PLAYER.brakeDecel : PLAYER.coastDecel) * dt);
    }

    // Steering: manual input wins; otherwise seek a swiped lane.
    let axis = clamp(input.steer, -1, 1);
    if (Math.abs(axis) > 0.01) {
      this.laneTarget = null;
    } else if (this.laneTarget !== null) {
      const dx = LANE_CENTERS[this.laneTarget] - p.x;
      axis = clamp(dx * PLAYER.laneSeekGain, -1, 1);
      if (Math.abs(dx) < PLAYER.laneSnapEpsilon) {
        p.x = LANE_CENTERS[this.laneTarget];
        axis = 0;
        p.vx = 0;
        this.laneTarget = null;
      }
    }
    const speedFrac = clamp(p.speed / this.capabilities.nitroSpeed, 0, 1);
    const wet = this.weather === 'rain';
    const lateralMax = lerp(this.capabilities.lateralSpeedLow, this.capabilities.lateralSpeedHigh, speedFrac) * (wet ? WEATHER.wetLateralSpeed : 1);
    p.vx = damp(p.vx, axis * lateralMax, this.capabilities.lateralResponse * (wet ? WEATHER.wetGrip : 1), dt);
    p.x += p.vx * dt;
    const limit = ROAD_HALF_WIDTH - p.halfWidth - PLAYER.edgeMargin;
    if (Math.abs(p.x) > limit) {
      p.x = Math.sign(p.x) * limit;
      p.vx = 0;
    }
    p.steer = damp(p.steer, axis, 10, dt);

    this.stats.distance += p.speed * dt;
    this.scroll += p.speed * dt;
    this.stats.topSpeed = Math.max(this.stats.topSpeed, p.speed);
    this.stats.duration += dt;
  }

  private resolveContacts() {
    const p = this.player;
    const hitHalfWidth = p.halfWidth * PLAYER.hitboxScale;
    for (const o of this.traffic.pool) {
      if (!o.active || o.passed) continue;
      const dz = Math.abs(o.z);
      const reachZ = p.halfLength + o.halfLength;
      const dx = Math.abs(o.x - p.x);
      if (o.kind === 'coin') {
        if (dz < reachZ && dx < hitHalfWidth + o.halfWidth) {
          o.active = false;
          this.stats.coins += COINS.value;
          this.emit({ type: 'coin', amount: COINS.value });
        } else if (o.z > reachZ) {
          o.active = false;
        }
        continue;
      }
      if (!o.hit && dz < reachZ && dx < hitHalfWidth + o.halfWidth && p.invuln <= 0) {
        this.hit(o);
        if (this.phase !== 'playing') return;
        continue;
      }
      // Fully behind the car: decide near miss once.
      if (o.z > reachZ) {
        o.passed = true;
        const gap = dx - (p.halfWidth + o.halfWidth);
        if (o.hit || p.invuln > 0) continue;
        if (gap < SCORING.nearMissGap) this.nearMiss(o, false);
        else if (gap < SCORING.closePassGap && p.speed >= SCORING.closePassMinSpeed) this.nearMiss(o, true);
      }
    }
  }

  /** `close` is the wider, cheaper "close pass"; otherwise a true near miss. */
  private nearMiss(o: Obstacle, close: boolean) {
    this.combo += 1;
    this.comboTimer = SCORING.comboWindow;
    this.multiplier = Math.min(SCORING.maxMultiplier, 1 + this.combo * SCORING.comboStep);
    const base = SCORING.nearMissPoints * (close ? SCORING.closePassPointsFactor : 1);
    const points = Math.round(base * this.multiplier);
    this.stats.score += points;
    this.stats.nearMisses += 1;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    this.player.nitro = Math.min(1, this.player.nitro + (close ? NITRO.closePassRefill : NITRO.nearMissRefill));
    this.emit({
      type: 'nearMiss',
      close,
      points,
      combo: this.combo,
      multiplier: this.multiplier,
      tier: comboTier(this.combo),
      side: o.x < this.player.x ? -1 : 1,
    });
  }

  private endCombo() {
    if (this.combo > 0) this.emit({ type: 'comboEnd', combo: this.combo });
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
  }

  private hit(o: Obstacle) {
    const p = this.player;
    o.hit = true;
    const impactSpeed = Math.abs(p.speed - o.speed);
    const damage = Math.min(DAMAGE.maxPerImpact, DAMAGE.base + impactSpeed * DAMAGE.perMeterPerSecond);
    p.damage = Math.min(DAMAGE.max, p.damage + damage);
    p.invuln = COLLISION.invulnSeconds;
    p.speed = Math.max(this.minSpeed(), p.speed * COLLISION.hitSpeedFactor);
    p.shake = 1;
    p.flash = 1;
    p.boosting = false;
    const away = Math.sign(p.x - o.x) || (this.rng.chance(0.5) ? 1 : -1);
    p.vx = away * COLLISION.knockbackSpeed;
    this.laneTarget = null;
    this.endCombo();
    this.emit({ type: 'hit', damage, totalDamage: p.damage, impactSpeed });
    if (p.damage >= DAMAGE.wreckAt) {
      this.phase = 'over';
      this.emit({ type: 'gameOver' });
    }
  }

  private updateScore(dt: number) {
    this.stats.score += this.player.speed * dt * SCORING.pointsPerMeter * this.multiplier;
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.endCombo();
    }
  }
}

/** The single game instance shared by the renderer and the UI. */
export const game = new Game();
